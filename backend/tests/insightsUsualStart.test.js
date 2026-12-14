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

async function insightsWith(timedSessions) {
  pool.query.mockReset();
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes("FROM users WHERE external_id")) {
      return { rows: [{ id: 7, account_tier: 1, timezone: "UTC", total_focus_minutes: 0 }] };
    }
    if (sql.includes("AS usual_start_hour")) {
      return { rows: [{ best_hour: 10, usual_start_hour: 9, timed_sessions: timedSessions }] };
    }
    return { rows: [] };
  });
  return (await fetch(`${server.baseUrl}/api/stats/insights`)).json();
}

describe("GET /api/stats/insights — the usual start hour", () => {
  it("waits for five sessions before naming an hour", async () => {
    expect((await insightsWith(4)).usual_start_hour).toBeNull();
  });

  it("names it from five sessions on", async () => {
    expect((await insightsWith(5)).usual_start_hour).toBe(9);
  });

  it("still sends best_hour, which older app versions read", async () => {
    expect((await insightsWith(5)).best_hour).toBe(10);
  });
});
