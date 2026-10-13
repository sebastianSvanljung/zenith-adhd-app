jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../lib/realtime.js", () => ({
  pushUserPatch: jest.fn().mockResolvedValue(undefined),
  presenceMap: new Map(),
  broadcastPresence: jest.fn(),
  setPresencePaused: jest.fn(),
}));
jest.mock("../analytics.js", () => ({
  track: jest.fn(),
  captureException: jest.fn(),
  identify: jest.fn(),
}));
jest.mock("../achievementService.js", () => ({ evaluateAchievements: jest.fn().mockResolvedValue([]) }));

const pool = require("../lib/db.js");
const router = require("../routes/tasks.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const TASK_ID = 901;
const USER_ID = 8;
const START = new Date("2026-09-26T11:24:00Z");

let server;
let client;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  client = { query: jest.fn(), release: jest.fn() };
  pool.connect.mockReset();
  pool.connect.mockResolvedValue(client);
  jest.spyOn(Math, "random").mockReturnValue(0.99); // no loot drop noise
});
afterEach(() => { jest.restoreAllMocks(); });

// A session that pushes the streak from 29 to exactly 30 — the day
// STREAK_MILESTONES[30].shieldUnlock fires. `milestoneAlreadyClaimedBefore`
// simulates the user having crossed 30 once already on this account, which is
// exactly the state that used to permanently block the shield from ever
// coming back (PRIMARY KEY (user_id, milestone) conflicts on re-insert).
function fakeDatabase({ role = "FREE", milestoneAlreadyClaimedBefore = false } = {}) {
  const deadline = new Date(START.getTime() + 5 * 60000);

  const responses = {
    'AS "taskName"': [{
      id: TASK_ID, taskName: "Showcase", durationMinutes: 5, stakeAmount: 250, userId: USER_ID,
      status: "ACTIVE", skillId: 3, neuralMult: 1, createdAt: START, deadline,
      pausedAt: null, deadlinePassed: true, secondsRemaining: 0,
    }],
    // Old streak: 29, the value streakCount is read from before the UPDATE.
    "COALESCE(total_focus_minutes": [{
      xp: 0, level: 5, total_xp: 0, credits: 0, account_tier: role === "FREE" ? 0 : role === "PRO" ? 1 : 2, role,
      streak: 29, first_task_completed: true, timezone: "UTC", total_focus_minutes: 0,
    }],
    'AS "start"': [],
    "user_skills.prestige_boost_until": [{
      id: 11, xp: 0, level: 4, next_level_xp: 100, prestige_level: 0,
      prestige_boost_until: null, skill_name: "Recovery",
    }],
    "skill_id = ANY": [{ skill_id: 3, level: 4, prestige_level: 0, prestige_boost_until: null }],
    // New streak: 30 — the exact milestone day.
    "SET xp = $1": [{ streak: 30, level: 5, account_tier: role === "FREE" ? 0 : role === "PRO" ? 1 : 2 }],
  };

  client.query.mockImplementation(async (sql) => {
    if (sql.includes("INSERT INTO streak_milestones")) {
      // ON CONFLICT DO NOTHING: rowCount 1 the first time this milestone is
      // ever claimed, 0 every time after — this is the exact mechanic that
      // used to also block the shield grant.
      return { rows: [], rowCount: milestoneAlreadyClaimedBefore ? 0 : 1 };
    }
    for (const [fragment, rows] of Object.entries(responses)) {
      if (sql.includes(fragment)) return { rows };
    }
    return { rows: [] }; // BEGIN, COMMIT, and every other plain UPDATE/INSERT
  });
}

function completeTask() {
  return fetch(`${server.baseUrl}/api/tasks/${TASK_ID}/complete`, { method: "POST" });
}

function shieldUpdateWasRun() {
  return client.query.mock.calls.some(
    ([sql, params]) => sql.includes("UPDATE users SET streak_shield = true") && params[0] === String(USER_ID),
  );
}

describe("streak shield grant at the 30-day milestone", () => {
  it("grants the shield the first time anyone (FREE included) hits 30 days", async () => {
    fakeDatabase({ role: "FREE", milestoneAlreadyClaimedBefore: false });

    const body = await (await completeTask()).json();

    expect(shieldUpdateWasRun()).toBe(true);
    expect(body.milestone?.shield_unlocked).toBe(true);
  });

  it("re-grants the shield on a second 30-day streak, even though the milestone reward was already claimed once", async () => {
    fakeDatabase({ role: "FREE", milestoneAlreadyClaimedBefore: true });

    const body = await (await completeTask()).json();

    // The bug: this used to depend on milestoneInsert.rowCount === 1, which is
    // 0 here (already claimed before) — so the shield update never ran at all.
    expect(shieldUpdateWasRun()).toBe(true);
    // The client must still be told the shield came back, even on a re-grant —
    // otherwise the account's streak_shield flips true with no celebration and
    // no confirmation anywhere on screen.
    expect(body.milestone?.shield_unlocked).toBe(true);
    // The one-time credits/loot reward correctly does NOT re-fire.
    expect(body.milestone?.credits_earned).toBe(0);
    expect(body.milestone?.loot).toBeNull();
  });

  it("re-grants it the same way for PRO and ELITE, not just FREE", async () => {
    for (const role of ["PRO", "ELITE"]) {
      client.query.mockReset();
      fakeDatabase({ role, milestoneAlreadyClaimedBefore: true });
      await completeTask();
      expect(shieldUpdateWasRun()).toBe(true);
    }
  });
});
