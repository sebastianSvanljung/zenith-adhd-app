jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));

const pool = require("../lib/db.js");
const router = require("../routes/achievements.js");
const { ACHIEVEMENTS, isSealed } = require("../achievements.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });

function fakeDatabase({ unlockedKeys = [] } = {}) {
  pool.query.mockReset();
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes("FROM users WHERE external_id")) return { rows: [{ id: 7 }] };
    if (sql.includes("SELECT achievement_key, unlocked_at")) {
      return { rows: unlockedKeys.map(key => ({ achievement_key: key, unlocked_at: "2026-09-18T10:00:00Z" })) };
    }
    if (sql.includes("FROM tasks WHERE user_id")) return { rows: [{}] };
    return { rows: [] };
  });
}

async function getAchievements() {
  const response = await fetch(`${server.baseUrl}/achievements`);
  return { status: response.status, body: await response.json() };
}

const SEALED_COUNT = ACHIEVEMENTS.filter(isSealed).length;

describe("GET /achievements, with the leaderboard awards sealed", () => {
  it("hides sealed awards from someone who has not earned them", async () => {
    fakeDatabase();

    const { body } = await getAchievements();

    expect(SEALED_COUNT).toBeGreaterThan(0);
    expect(body.achievements.map(award => award.category)).not.toContain("Leaderboard");
    expect(body.total_count).toBe(ACHIEVEMENTS.length - SEALED_COUNT);
    expect(body.achievements).toHaveLength(body.total_count);
  });

  it("keeps a sealed award visible, and counted, for someone who already earned it", async () => {
    fakeDatabase({ unlockedKeys: ["leaderboard_win_1"] });

    const { body } = await getAchievements();

    expect(body.achievements.map(award => award.key)).toContain("leaderboard_win_1");
    expect(body.total_count).toBe(ACHIEVEMENTS.length - SEALED_COUNT + 1);
    expect(body.unlocked_count).toBe(1);
  });

  it("sends every award's how-to-earn instruction", async () => {
    fakeDatabase();

    const { body } = await getAchievements();

    expect(body.achievements.every(award => typeof award.howToEarn === "string" && award.howToEarn !== "")).toBe(true);
    const sessionsTen = body.achievements.find(award => award.key === "sessions_10");
    expect(sessionsTen.howToEarn).toBe("Finish 10 focus sessions.");
  });

  it("keeps sending lootRarity, which installed app versions read", async () => {
    fakeDatabase();

    const { body } = await getAchievements();

    const sessionsTen = body.achievements.find(award => award.key === "sessions_10");
    expect(sessionsTen.lootRarity).toBe("Uncommon");
  });
});
