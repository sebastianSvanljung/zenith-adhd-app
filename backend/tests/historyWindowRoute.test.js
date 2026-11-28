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

function asTier(accountTier) {
  pool.query.mockReset();
  pool.query
    .mockResolvedValueOnce({ rows: [{ account_tier: accountTier }] })
    .mockResolvedValueOnce({ rows: [] });
}

async function sessionsQuery(path) {
  await fetch(`${server.baseUrl}${path}`);
  return pool.query.mock.calls[1];
}

describe("GET /api/stats/summit-history, how far back", () => {
  it.each([[0, 7], [1, 90], [2, 365]])("limits tier %i to %i days", async (tier, days) => {
    asTier(tier);

    const [sql, params] = await sessionsQuery("/api/stats/summit-history?limit=5000");

    expect(sql).toContain("completed_at >= NOW() - ($3::int * INTERVAL '1 day')");
    expect(params).toEqual(["user_test", 5000, days]);
  });

  it("never sends more rows than the ceiling, whatever is asked for", async () => {
    asTier(2);

    const [, params] = await sessionsQuery("/api/stats/summit-history?limit=999999");

    expect(params[1]).toBe(5000);
  });
});

describe("GET /api/stats/export-csv, how far back", () => {
  it.each([[1, 90], [2, 365]])("exports the same window as History for tier %i: %i days", async (tier, days) => {
    asTier(tier);

    const [sql, params] = await sessionsQuery("/api/stats/export-csv");

    expect(sql).toContain("completed_at >= NOW() - ($2::int * INTERVAL '1 day')");
    expect(params).toEqual(["user_test", days, 5000]);
  });

  it("still refuses the free tier", async () => {
    asTier(0);

    const response = await fetch(`${server.baseUrl}/api/stats/export-csv`);

    expect(response.status).toBe(403);
  });
});
