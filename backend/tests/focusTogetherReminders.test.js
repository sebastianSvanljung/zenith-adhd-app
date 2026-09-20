jest.mock("node-cron", () => ({ schedule: jest.fn() }));
jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../lib/push.js", () => ({ sendExpoPushToUser: jest.fn().mockResolvedValue(undefined) }));

const cron = require("node-cron");
const pool = require("../lib/db.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { registerFocusTogetherReminders } = require("../cron/focusTogetherReminders.js");

const CREATOR_ID = 7;
const INVITEE_ID = 12;
const TICK_MINUTES = 1;

const sessionRow = {
  id: 1, creator_id: CREATOR_ID, invitee_id: INVITEE_ID,
  creator_username: "golfer", invitee_username: "sam", minutes_left: 5,
};

let runTick;
beforeEach(() => {
  pool.query.mockReset();
  sendExpoPushToUser.mockClear();
  cron.schedule.mockClear();
  registerFocusTogetherReminders();
  runTick = cron.schedule.mock.calls[0][1];
});

// Answers each query by matching a fragment of its SQL; anything not listed
// (the expiry sweep, for one) just returns no rows.
function fakeDatabase(rowsByFragment) {
  pool.query.mockImplementation(async (sql) => {
    for (const [fragment, rows] of Object.entries(rowsByFragment)) {
      if (sql.includes(fragment)) return { rows };
    }
    return { rows: [] };
  });
}

function findSql(fragment) {
  return pool.query.mock.calls.map(([sql]) => sql).find(sql => sql.includes(fragment));
}

// How many minutes ahead of the start the reminder query looks:
// "scheduled_at <= NOW() + INTERVAL '5 minutes'" gives 5.
function reminderLeadMinutes(sql) {
  const match = sql.match(/scheduled_at <= NOW\(\) \+ INTERVAL '(\d+) minutes'/);
  return Number(match[1]);
}

describe("Focus Together reminder cron", () => {
  it("runs every minute, so the start-time push lands when the Start button opens", () => {
    expect(cron.schedule.mock.calls[0][0]).toBe("* * * * *");
  });

  it("sends the reminder to both people, each told the other's name", async () => {
    fakeDatabase({ "SET reminder_sent_at": [sessionRow] });

    await runTick();

    expect(sendExpoPushToUser).toHaveBeenCalledTimes(2);
    expect(sendExpoPushToUser).toHaveBeenCalledWith(CREATOR_ID, expect.objectContaining({
      title: "Focus Together starts soon",
      body: expect.stringContaining("sam"),
    }));
    expect(sendExpoPushToUser).toHaveBeenCalledWith(INVITEE_ID, expect.objectContaining({
      body: expect.stringContaining("golfer"),
    }));
  });

  it("tells each person how many minutes are really left", async () => {
    fakeDatabase({ "SET reminder_sent_at": [{ ...sessionRow, minutes_left: 3 }] });

    await runTick();

    expect(sendExpoPushToUser).toHaveBeenCalledWith(CREATOR_ID, expect.objectContaining({
      body: "You and sam start in 3 min.",
    }));
  });

  it("sends the start-time ping to both people", async () => {
    fakeDatabase({ "SET start_ping_sent_at": [sessionRow] });

    await runTick();

    expect(sendExpoPushToUser).toHaveBeenCalledTimes(2);
    expect(sendExpoPushToUser).toHaveBeenCalledWith(CREATOR_ID, expect.objectContaining({ title: "It's time" }));
    expect(sendExpoPushToUser).toHaveBeenCalledWith(INVITEE_ID, expect.objectContaining({ title: "It's time" }));
  });

  it("sends nothing when no session is due", async () => {
    fakeDatabase({});

    await runTick();

    expect(sendExpoPushToUser).not.toHaveBeenCalled();
  });

  it("reminds people 5 minutes before the start", async () => {
    fakeDatabase({});

    await runTick();

    expect(reminderLeadMinutes(findSql("SET reminder_sent_at"))).toBe(5);
  });

  // A window no wider than the tick lets a session fall between two ticks and
  // never be notified at all.
  it("keeps the reminder window wider than the tick interval", async () => {
    fakeDatabase({});

    await runTick();

    expect(reminderLeadMinutes(findSql("SET reminder_sent_at"))).toBeGreaterThan(TICK_MINUTES);
  });

  // "Starts in 3 min" after the start has passed would be wrong, and the start-time
  // ping covers that moment.
  it("never sends the reminder once the start time has passed", async () => {
    fakeDatabase({});

    await runTick();

    expect(findSql("SET reminder_sent_at")).toContain("scheduled_at > NOW()");
  });

  // The Start button opens exactly at the scheduled time, so a push that arrived
  // before it would send someone to a locked button.
  it("never sends the start-time ping before the scheduled time", async () => {
    fakeDatabase({});

    await runTick();

    const sql = findSql("SET start_ping_sent_at");
    expect(sql).toContain("scheduled_at <= NOW()");
    expect(sql).not.toContain("NOW() +"); // no look-ahead into the future
  });

  it("swallows a database error instead of crashing the scheduler", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    pool.query.mockRejectedValue(new Error("connection lost"));

    await expect(runTick()).resolves.toBeUndefined();

    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
