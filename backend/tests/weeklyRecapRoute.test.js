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

function fakeDatabase({ tier = 0, timezone = "Europe/Helsinki", thisWeek, trend } = {}) {
  const thisWeekRow = thisWeek ?? { session_count: 3, total_minutes: 90, top_skill: "Resolve" };
  pool.query.mockReset();
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes("FROM users WHERE external_id")) {
      return { rows: [{ id: 7, account_tier: tier, timezone }] };
    }
    if (sql.includes("generate_series")) {
      return { rows: trend ?? [] };
    }
    if (sql.includes("top_skill")) {
      return { rows: [thisWeekRow] };
    }
    return { rows: [] };
  });
}

function getRecap() {
  return fetch(`${server.baseUrl}/api/stats/weekly-recap`);
}

describe("GET /api/stats/weekly-recap — this week, free for everyone", () => {
  it("returns this week's data for a free user with no trend", async () => {
    fakeDatabase({ tier: 0 });

    const response = await getRecap();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.thisWeek).toEqual({ session_count: 3, total_minutes: 90, top_skill: "Resolve" });
    expect(body.trend).toBeNull();
  });

  it("uses the player's own timezone, not a raw NOW()", async () => {
    fakeDatabase({ tier: 0, timezone: "America/New_York" });

    await getRecap();

    const [sql, params] = pool.query.mock.calls.find(([text]) => text.includes("top_skill"));
    expect(sql).toContain("(NOW() AT TIME ZONE $2)");
    expect(sql).not.toMatch(/\bCURRENT_DATE\b/);
    expect(params).toEqual(["7", "America/New_York"]);
  });

  it("404s when the user row can't be found", async () => {
    pool.query.mockReset();
    pool.query.mockImplementation(async (sql) => {
      if (sql.includes("FROM users WHERE external_id")) return { rows: [] };
      return { rows: [] };
    });

    const response = await getRecap();
    expect(response.status).toBe(404);
  });
});

describe("GET /api/stats/weekly-recap — the trend, PRO+ only", () => {
  it("does not query the trend at all for a free user", async () => {
    fakeDatabase({ tier: 0 });

    await getRecap();

    expect(pool.query.mock.calls.some(([sql]) => sql.includes("generate_series"))).toBe(false);
  });

  it("gives PRO the past 4 weeks", async () => {
    fakeDatabase({ tier: 1, trend: [{ week_start: "2026-10-05", session_count: 2, total_minutes: 60 }] });

    const response = await getRecap();
    const body = await response.json();

    const [, params] = pool.query.mock.calls.find(([sql]) => sql.includes("generate_series"));
    expect(params[1]).toBe(4);
    expect(body.trend).toEqual([{ week_start: "2026-10-05", session_count: 2, total_minutes: 60 }]);
  });

  it("gives ELITE the past 12 weeks", async () => {
    fakeDatabase({ tier: 2, trend: [] });

    await getRecap();

    const [, params] = pool.query.mock.calls.find(([sql]) => sql.includes("generate_series"));
    expect(params[1]).toBe(12);
  });
});
