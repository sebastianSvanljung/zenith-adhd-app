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

const TASK_ID = 900;
const USER_ID = 7;
const START = new Date("2026-09-26T11:24:00Z");

let server;
let client;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  client = { query: jest.fn(), release: jest.fn() };
  pool.connect.mockReset();
  pool.connect.mockResolvedValue(client);
  // No loot drop, so the response only holds what the session itself earned.
  jest.spyOn(Math, "random").mockReturnValue(0.99);
});
afterEach(() => { jest.restoreAllMocks(); });

// A finished 5 minute Recovery session (stake 250, standard hours), started at
// START. `pausedMinutes` is how long it sat paused: resuming pushes the deadline
// out by that long and leaves created_at alone, exactly as the resume route does.
function fakeDatabase({
  pausedMinutes = 0, tier = 0, role = "FREE", skillLevel = 4,
  prestigeLevel = 0, boostUntil = null, neuralMult = 1,
} = {}) {
  const deadline = new Date(START.getTime() + (5 + pausedMinutes) * 60000);

  const responses = {
    'AS "taskName"': [{
      id: TASK_ID, taskName: "Showcase", durationMinutes: 5, stakeAmount: 250, userId: USER_ID,
      status: "ACTIVE", skillId: 3, neuralMult, createdAt: START, deadline,
      pausedAt: null, deadlinePassed: true, secondsRemaining: 0,
    }],
    "COALESCE(total_focus_minutes": [{
      xp: 0, level: 5, total_xp: 0, credits: 0, account_tier: tier, role,
      streak: 1, first_task_completed: true, timezone: "UTC", total_focus_minutes: 0,
    }],
    'AS "start"': [],
    "user_skills.prestige_boost_until": [{
      id: 11, xp: 0, level: skillLevel, next_level_xp: 100, prestige_level: prestigeLevel,
      prestige_boost_until: boostUntil, skill_name: "Recovery",
    }],
    // The running-session list and the skill state its estimate is worked out from.
    "SELECT id FROM users WHERE external_id": [{ id: USER_ID }],
    "LEFT JOIN skills": [{
      id: TASK_ID, skill_id: 3, skill_name: "Recovery", duration_minutes: 5, stake_amount: 250,
      neural_mult: neuralMult, deadline, status: "ACTIVE",
    }],
    "skill_id = ANY": [{
      skill_id: 3, level: skillLevel, prestige_level: prestigeLevel, prestige_boost_until: boostUntil,
    }],
    "SET xp = $1": [{ streak: 2, level: 5, account_tier: tier }],
  };

  const answer = async (sql) => {
    for (const [fragment, rows] of Object.entries(responses)) {
      if (sql.includes(fragment)) return { rows };
    }
    return { rows: [] }; // BEGIN, COMMIT, and every plain UPDATE or INSERT
  };
  client.query.mockImplementation(answer);
  pool.query.mockImplementation(answer); // the list endpoint reads through the pool
}

function runningTasks() {
  return fetch(`${server.baseUrl}/api/tasks`);
}

function completeTask() {
  return fetch(`${server.baseUrl}/api/tasks/${TASK_ID}/complete`, { method: "POST" });
}

describe("POST /api/tasks/:id/complete — what a session pays", () => {
  it("pays a 5 minute session its own stake and skill XP", async () => {
    fakeDatabase();

    const body = await (await completeTask()).json();

    // stake 250 x 1.5 = 375, plus skill XP 5 min x 50 x (1 + level 4 x 0.05) = 300
    expect(body.xp_earned).toBe(675);
    expect(body.credits_earned).toBe(25);
    expect(body.credited_minutes).toBe(5);
    expect(body.total_focus_minutes).toBe(5);
  });

  // The pause allowance depends on the plan: 3 minutes on FREE, 8 on PRO, 15 on
  // ELITE. Time spent paused is not focus time, so it must never change the
  // payout, and so it can never make one plan earn more than another.
  it.each([
    ["FREE",  3,  0, "FREE"],
    ["PRO",   8,  1, "PRO"],
    ["ELITE", 15, 2, "ELITE"],
  ])("pays a %s player the same after pausing for %i minutes", async (name, pausedMinutes, tier, role) => {
    fakeDatabase({ tier, role, pausedMinutes });

    const body = await (await completeTask()).json();

    expect(body.xp_earned).toBe(675);
    expect(body.credits_earned).toBe(25);
    expect(body.credited_minutes).toBe(5);
    expect(body.total_focus_minutes).toBe(5);
  });

  it("pays every plan the same for the same session", async () => {
    const payouts = [];
    for (const [tier, role] of [[0, "FREE"], [1, "PRO"], [2, "ELITE"]]) {
      client.query.mockReset();
      fakeDatabase({ tier, role });
      const body = await (await completeTask()).json();
      payouts.push([body.xp_earned, body.credits_earned]);
    }

    expect(payouts).toEqual([[675, 25], [675, 25], [675, 25]]);
  });
});
