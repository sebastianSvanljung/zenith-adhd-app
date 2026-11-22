jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../lib/push.js", () => ({ sendExpoPushToUser: jest.fn().mockResolvedValue() }));
jest.mock("../lib/economy.js", () => ({ isEligibleForReengagementPush: jest.fn() }));

let capturedJob;
jest.mock("node-cron", () => ({
  schedule: (expression, job) => { capturedJob = job; },
}));

const pool = require("../lib/db.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { isEligibleForReengagementPush } = require("../lib/economy.js");
const { registerReengagementPush } = require("../cron/reengagementPush.js");

beforeAll(() => { registerReengagementPush(); });
beforeEach(() => {
  pool.query.mockReset();
  sendExpoPushToUser.mockClear();
  isEligibleForReengagementPush.mockReset();
});

function runCronAgainst(candidateRows) {
  const calls = [];
  pool.query.mockImplementation(async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("WHERE streak_last_updated IS NOT NULL")) return { rows: candidateRows };
    return {};
  });
  return capturedJob().then(() => calls);
}

describe("re-engagement push cron", () => {
  it("pushes every eligible lapsed user and flags them as sent", async () => {
    isEligibleForReengagementPush.mockReturnValue(true);
    const calls = await runCronAgainst([{ id: 1, days_since_last_session: 10 }]);

    expect(sendExpoPushToUser).toHaveBeenCalledWith(1, expect.objectContaining({ title: "Pick up where you left off" }));

    const flagUpdate = calls.find(call => call.sql.includes("reengagement_push_sent = true"));
    expect(flagUpdate.params[0]).toEqual([1]);
  });

  it("skips users the eligibility rule rejects", async () => {
    isEligibleForReengagementPush.mockReturnValue(false);
    const calls = await runCronAgainst([{ id: 1, days_since_last_session: 1 }]);

    expect(sendExpoPushToUser).not.toHaveBeenCalled();
    expect(calls.some(call => call.sql.includes("reengagement_push_sent = true"))).toBe(false);
  });

  it("only flags the eligible users in a mixed batch, not the skipped ones", async () => {
    isEligibleForReengagementPush.mockImplementation(daysSinceLastSession => daysSinceLastSession >= 5);
    const calls = await runCronAgainst([
      { id: 1, days_since_last_session: 10 },
      { id: 2, days_since_last_session: 1 },
    ]);

    expect(sendExpoPushToUser).toHaveBeenCalledTimes(1);
    expect(sendExpoPushToUser).toHaveBeenCalledWith(1, expect.anything());

    const flagUpdate = calls.find(call => call.sql.includes("reengagement_push_sent = true"));
    expect(flagUpdate.params[0]).toEqual([1]);
  });

  it("does nothing when there are no candidates at all", async () => {
    const calls = await runCronAgainst([]);

    expect(sendExpoPushToUser).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1); // just the initial SELECT, no UPDATE
  });
});
