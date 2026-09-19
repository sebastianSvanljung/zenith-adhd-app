jest.mock("node-cron", () => ({ schedule: jest.fn() }));
jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../lib/push.js", () => ({ sendExpoPushToUser: jest.fn().mockResolvedValue(undefined) }));

const cron = require("node-cron");
const pool = require("../lib/db.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { registerFocusTogetherReminders } = require("../cron/focusTogetherReminders.js");

const CREATOR_ID = 7;
const INVITEE_ID = 12;
const TICK_MINUTES = 5;

const sessionRow = {
  id: 1, creator_id: CREATOR_ID, invitee_id: INVITEE_ID,
  creator_username: "golfer", invitee_username: "sam",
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

// Width in minutes of a "BETWEEN NOW() ± a AND NOW() ± b" window.
function windowWidthMinutes(sql) {
  const match = sql.match(/BETWEEN NOW\(\) ([+-]) INTERVAL '(\d+) minutes' AND NOW\(\) ([+-]) INTERVAL '(\d+) minutes'/);
  const start = (match[1] === "-" ? -1 : 1) * Number(match[2]);
  const end = (match[3] === "-" ? -1 : 1) * Number(match[4]);
  return end - start;
}

describe("Focus Together reminder cron", () => {
  it("runs every five minutes", () => {
    expect(cron.schedule.mock.calls[0][0]).toBe("*/5 * * * *");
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

  // The cron only wakes every 5 minutes. A window narrower than that lets a
  // session fall between two ticks and never be notified at all.
  it.each([
    ["reminder", "SET reminder_sent_at"],
    ["start-time ping", "SET start_ping_sent_at"],
  ])("keeps the %s window wider than the tick interval", async (name, fragment) => {
    fakeDatabase({});

    await runTick();

    expect(windowWidthMinutes(findSql(fragment))).toBeGreaterThan(TICK_MINUTES);
  });

  it("swallows a database error instead of crashing the scheduler", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    pool.query.mockRejectedValue(new Error("connection lost"));

    await expect(runTick()).resolves.toBeUndefined();

    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
