jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../lib/clients.js", () => ({ clerkClient: {} }));
jest.mock("../lib/realtime.js", () => ({ pushUserPatch: jest.fn().mockResolvedValue(undefined) }));

const pool = require("../lib/db.js");
const router = require("../routes/users.js");
const { CHALLENGES } = require("../lib/dailyChallenge.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  pool.query.mockReset();
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes("FROM users WHERE external_id")) {
      return { rows: [{ id: 7, local_today: "2026-09-26", sessions_today: "1", minutes_today: "5", skills_today: "1", last_7_days: [] }] };
    }
    return { rows: [] };
  });
});

describe("GET /user/:externalId — the player's own day", () => {
  it("sends the player's date and the challenge picked for it", async () => {
    const response = await fetch(`${server.baseUrl}/user/user_test`);
    const body = await response.json();

    expect(body.local_today).toBe("2026-09-26");
    // Day-of-year 269 % CHALLENGES.length (12) = 5.
    const expectedIndex = 269 % CHALLENGES.length;
    expect(body.daily_challenge_index).toBe(expectedIndex);
    expect(body.daily_challenge_reward).toBe(CHALLENGES[expectedIndex].reward);
  });

  it("works out today's counters and the seven-day strip on the player's own calendar day", async () => {
    await fetch(`${server.baseUrl}/user/user_test`);

    const [sql] = pool.query.mock.calls.find(([text]) => text.includes("FROM users WHERE external_id"));
    expect(sql).not.toContain("CURRENT_DATE");
    expect(sql).not.toContain("completed_at::date");
    // three counters, the strip's completion check, and the strip's two ends
    expect(sql.match(/AT TIME ZONE COALESCE\(users\.timezone, 'UTC'\)/g).length).toBeGreaterThanOrEqual(8);
  });
});
