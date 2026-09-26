jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));

const pool = require("../lib/db.js");
const router = require("../routes/stats.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  pool.query.mockReset();
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes("FROM users WHERE external_id")) {
      return { rows: [{ id: 7, account_tier: 2, timezone: "Europe/Helsinki", total_focus_minutes: 0 }] };
    }
    return { rows: [] };
  });
});

describe("GET /api/stats/insights — the heatmap's window", () => {
  it("ends on the player's own today, using their stored timezone", async () => {
    const response = await fetch(`${server.baseUrl}/api/stats/insights`);
    expect(response.status).toBe(200);

    const [sql, params] = pool.query.mock.calls.find(([text]) => text.includes("generate_series"));
    expect(sql).toContain("(NOW() AT TIME ZONE $3)::date");
    expect(sql).not.toContain("CURRENT_DATE");
    expect(params).toEqual([7, 364, "Europe/Helsinki"]);
  });
});
