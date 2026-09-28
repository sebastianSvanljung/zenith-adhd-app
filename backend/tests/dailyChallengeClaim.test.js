jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../lib/realtime.js", () => ({
  sseClients: new Map(),
  sseTokens: new Map(),
  presenceMap: new Map(),
  broadcastPresence: jest.fn(),
  pushUserPatch: jest.fn().mockResolvedValue(undefined),
}));

const pool = require("../lib/db.js");
const router = require("../routes/realtime.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => { pool.query.mockReset(); });

// 2026-09-26 is day 269 of the year, so its challenge is index 3: "Train 3 different
// skills". The next day, 2026-09-27, is index 4: "Complete 5 sessions today".
const SKILLS_DAY   = "2026-09-26";
const SESSIONS_DAY = "2026-09-27";

function fakeDatabase({ localToday, sessions = 0, minutes = 0, skills = 0, claimRows = [{ system_credits: 500 }] }) {
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes("AS local_today")) {
      return { rows: [{ local_today: localToday, sessions_today: String(sessions), minutes_today: String(minutes), skills_today: String(skills) }] };
    }
    if (sql.includes("UPDATE users")) {
      return { rows: claimRows, rowCount: claimRows.length };
    }
    return { rows: [] };
  });
}

function claim() {
  return fetch(`${server.baseUrl}/api/daily-challenge/claim`, { method: "POST" });
}

describe("POST /api/daily-challenge/claim — the player's own day", () => {
  it("checks the challenge for the player's date, not the server's", async () => {
    // Three skills trained meets the 26th's challenge but not the 27th's (5 sessions).
    fakeDatabase({ localToday: SKILLS_DAY, skills: 3 });
    expect((await claim()).status).toBe(200);

    fakeDatabase({ localToday: SESSIONS_DAY, skills: 3 });
    expect((await claim()).status).toBe(403);
  });

  it("refuses a claim before the day's target is met", async () => {
    fakeDatabase({ localToday: SKILLS_DAY, skills: 2 });

    const response = await claim();

    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("CHALLENGE_NOT_COMPLETE");
  });

  it("answers 409 when today's reward was already claimed", async () => {
    fakeDatabase({ localToday: SKILLS_DAY, skills: 3, claimRows: [] });

    expect((await claim()).status).toBe(409);
  });

  it("counts sessions and stamps the claim on the player's own calendar day", async () => {
    fakeDatabase({ localToday: SKILLS_DAY, skills: 3 });

    await claim();

    const statsSql = pool.query.mock.calls.find(([sql]) => sql.includes("AS local_today"))[0];
    const claimSql = pool.query.mock.calls.find(([sql]) => sql.includes("UPDATE users"))[0];
    for (const sql of [statsSql, claimSql]) {
      expect(sql).toContain("AT TIME ZONE COALESCE(users.timezone, 'UTC')");
      expect(sql).not.toContain("CURRENT_DATE");
    }
  });
});
