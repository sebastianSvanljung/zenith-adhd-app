jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../lib/realtime.js", () => ({ pushUserPatch: jest.fn().mockResolvedValue() }));
jest.mock("../lib/push.js", () => ({ sendExpoPushToUser: jest.fn().mockResolvedValue() }));

// node-cron's real schedule() waits for a clock tick, which a test can't do.
// Capturing the callback instead of letting it actually schedule means the
// reaper's own logic can be invoked directly, on demand, in a test.
let capturedJob;
jest.mock("node-cron", () => ({
  schedule: (expression, job) => { capturedJob = job; },
}));

const pool = require("../lib/db.js");
const { registerStreakReaper } = require("../cron/streakReaper.js");

beforeAll(() => { registerStreakReaper(); });
beforeEach(() => { pool.query.mockReset(); });

const ELITE_USER = { id: 1, external_id: "user_elite", username: "ev", streak: 12, streak_shield: true, streak_in_grace: false, role: "ELITE" };
const PRO_USER   = { id: 2, external_id: "user_pro",   username: "pv", streak: 5,  streak_shield: true, streak_in_grace: false, role: "PRO" };

function runReaperAgainst(expiredRows) {
  const calls = [];
  pool.query.mockImplementation(async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes("WHERE streak > 0")) return { rows: expiredRows };
    return { rows: [] };
  });
  return capturedJob().then(() => calls);
}

describe("streak reaper — shield auto-replenish (ELITE only)", () => {
  it("sets an ELITE user's shield back to true, not false, when it absorbs a missed day", async () => {
    const calls = await runReaperAgainst([ELITE_USER]);

    const shieldUpdate = calls.find(call => call.sql.includes("SET streak_shield = true"));
    expect(shieldUpdate).toBeDefined();
    expect(shieldUpdate.params[0]).toEqual([ELITE_USER.id]);

    // Never also run through the "consume it" branch for the same user.
    const consumeUpdate = calls.find(call => call.sql.includes("SET streak_shield = false"));
    expect(consumeUpdate).toBeUndefined();
  });

  it("still consumes a PRO user's one-time shield for good, same as before", async () => {
    const calls = await runReaperAgainst([PRO_USER]);

    const consumeUpdate = calls.find(call => call.sql.includes("SET streak_shield = false"));
    expect(consumeUpdate).toBeDefined();
    expect(consumeUpdate.params[0]).toEqual([PRO_USER.id]);

    const replenishUpdate = calls.find(call => call.sql.includes("SET streak_shield = true"));
    expect(replenishUpdate).toBeUndefined();
  });

  it("sorts a mixed batch correctly — each tier only ever gets its own update", async () => {
    const calls = await runReaperAgainst([ELITE_USER, PRO_USER]);

    const replenishUpdate = calls.find(call => call.sql.includes("SET streak_shield = true"));
    const consumeUpdate   = calls.find(call => call.sql.includes("SET streak_shield = false"));

    expect(replenishUpdate.params[0]).toEqual([ELITE_USER.id]);
    expect(consumeUpdate.params[0]).toEqual([PRO_USER.id]);
  });

  it("does nothing shield-related when nobody missed a day", async () => {
    const calls = await runReaperAgainst([]);
    // The initial SELECT always lists streak_shield as a column — only an
    // UPDATE touching it would mean the reaper acted on someone's shield.
    expect(calls.some(call => call.sql.includes("UPDATE") && call.sql.includes("streak_shield"))).toBe(false);
  });
});
