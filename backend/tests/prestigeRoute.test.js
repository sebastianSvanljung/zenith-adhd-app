jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../lib/realtime.js", () => ({
  pushUserPatch: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../analytics.js", () => ({
  track: jest.fn(),
  captureException: jest.fn(),
  identify: jest.fn(),
}));
jest.mock("../achievementService.js", () => ({ evaluateAchievements: jest.fn() }));

const pool = require("../lib/db.js");
const { track: trackEvent } = require("../analytics.js");
const { evaluateAchievements } = require("../achievementService.js");
const router = require("../routes/subscription.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const USER_ID = 7;

let server;
let client;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  client = { query: jest.fn(), release: jest.fn() };
  pool.connect.mockReset();
  pool.connect.mockResolvedValue(client);
  evaluateAchievements.mockReset();
  evaluateAchievements.mockResolvedValue([]);
});
afterEach(() => { jest.restoreAllMocks(); });

function fakeDatabase({ prestigeLevel = 1, systemCredits = 5000 } = {}) {
  const responses = {
    "FROM users WHERE external_id": [{ id: USER_ID }],
    "SET level = 1, xp = 0": [{
      id: 11, level: 1, xp: 0, prestige_level: prestigeLevel,
      next_level_xp: 500, skill_name: "Vitality",
    }],
    "SET system_credits = COALESCE": [{ system_credits: systemCredits }],
  };

  client.query.mockImplementation(async (sql) => {
    for (const [fragment, rows] of Object.entries(responses)) {
      if (sql.includes(fragment)) return { rows };
    }
    return { rows: [] }; // BEGIN, COMMIT, SAVEPOINT, RELEASE, ROLLBACK
  });
}

function prestige(skillName = "Vitality") {
  return fetch(`${server.baseUrl}/skills/prestige`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ skillName }),
  });
}

// evaluateAchievements used to only be wired into session completion
// (routes/tasks.js), never into this route — so a prestige-gated achievement
// like "Second Ascent" could sit un-awarded indefinitely if a player prestiged
// several skills without a fresh session completing in between each time.
describe("POST /skills/prestige — achievement evaluation", () => {
  it("evaluates achievements for the prestiging user and returns an empty list when none unlock", async () => {
    fakeDatabase();

    const body = await (await prestige()).json();

    expect(body.success).toBe(true);
    expect(evaluateAchievements).toHaveBeenCalledWith(USER_ID, client);
    expect(body.achievements_unlocked).toEqual([]);
  });

  it("surfaces a newly unlocked achievement in the response and tracks it", async () => {
    fakeDatabase();
    const unlocked = [{ key: "prestige_1", title: "Second Ascent", category: "Skills", lootRarity: "Epic", credits: 500 }];
    evaluateAchievements.mockResolvedValue(unlocked);

    const body = await (await prestige()).json();

    expect(body.achievements_unlocked).toEqual(unlocked);
    expect(trackEvent).toHaveBeenCalledWith("user_test", "achievement_unlocked", {
      key: "prestige_1", category: "Skills", rarity: "Epic",
    });
  });

  it("still completes the prestige if achievement evaluation throws", async () => {
    fakeDatabase();
    evaluateAchievements.mockRejectedValue(new Error("boom"));

    const res  = await prestige();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.achievements_unlocked).toEqual([]);
    expect(client.query).toHaveBeenCalledWith("COMMIT");
  });
});
