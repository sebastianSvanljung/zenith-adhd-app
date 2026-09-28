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

// The number the app shows while a session runs must be the number it is paid, for
// every plan and every way XP can be modified. Both come from computeSessionReward;
// this is what keeps the two endpoints feeding it the same facts.
describe("the estimate shown while a session runs matches what completion pays", () => {
  const FAR_FUTURE = "2100-01-01T00:00:00Z";
  const LONG_AGO   = "2000-01-01T00:00:00Z";

  it.each([
    ["FREE, plain",                       { tier: 0, role: "FREE" }],
    ["PRO, level 20, prestiged twice",    { tier: 1, role: "PRO", skillLevel: 20, prestigeLevel: 2 }],
    ["ELITE, post-prestige boost active", { tier: 2, role: "ELITE", prestigeLevel: 1, boostUntil: FAR_FUTURE }],
    ["ELITE, boost already over",         { tier: 2, role: "ELITE", prestigeLevel: 1, boostUntil: LONG_AGO }],
    ["PRO, started in the Peak window",   { tier: 1, role: "PRO", neuralMult: 1.25 }],
    ["FREE, started in REDZONE",          { tier: 0, role: "FREE", neuralMult: 0.5 }],
    ["ELITE, REDZONE but prestiged",      { tier: 2, role: "ELITE", neuralMult: 0.5, prestigeLevel: 1 }],
    ["ELITE, paused for 15 minutes",      { tier: 2, role: "ELITE", pausedMinutes: 15 }],
    ["PRO, paused for 8 minutes",         { tier: 1, role: "PRO", pausedMinutes: 8, skillLevel: 40 }],
  ])("%s", async (name, options) => {
    fakeDatabase(options);
    const [listed] = await (await runningTasks()).json();

    fakeDatabase(options);
    const paid = await (await completeTask()).json();

    expect(listed.estimated_xp).toBe(paid.xp_earned);
  });

  it("also sends the skill's own part, which is what the skill bar preview needs", async () => {
    fakeDatabase();

    const [listed] = await (await runningTasks()).json();

    // stake 250 x 1.5 = 375 goes to the total only; 5 x 50 x 1.2 = 300 goes into the skill
    expect(listed.estimated_xp).toBe(675);
    expect(listed.estimated_skill_xp).toBe(300);
  });

  it("leaves the estimate out, and the session intact, if the skill lookup fails", async () => {
    fakeDatabase();
    const failingLookup = pool.query.getMockImplementation();
    pool.query.mockImplementation(async (sql) => {
      if (sql.includes("skill_id = ANY")) throw new Error("connection lost");
      return failingLookup(sql);
    });
    jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await runningTasks();
    const [listed] = await response.json();

    expect(response.status).toBe(200);
    expect(listed.id).toBe(TASK_ID);
    expect(listed.estimated_xp).toBeUndefined();
  });
});
