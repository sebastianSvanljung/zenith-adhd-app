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
// bonusLimiter caps this route at 5 requests/hour, shared across every test in this
// file since they all hit the same running server — real enough to trip once this
// file has more than 5 `claim()` calls total. Bypassed here the same way auth is.
jest.mock("../lib/rateLimiters.js", () => ({
  bonusLimiter: (req, res, next) => next(),
}));

const pool = require("../lib/db.js");
const router = require("../routes/realtime.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => { pool.query.mockReset(); });

// 2026-01-01 is day-of-year 1, so its challenge is index 1: "Complete 3 sessions
// today" (target 3). The next day, 2026-01-02, is index 2: "Complete 4 sessions
// today" (target 4) — same metric, different target, so 3 real sessions meets the
// first day's challenge but falls short of the second's.
const FIRST_DAY  = "2026-01-01";
const SECOND_DAY = "2026-01-02";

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
    // 3 sessions meets the 1st's challenge (target 3) but not the 2nd's (target 4).
    fakeDatabase({ localToday: FIRST_DAY, sessions: 3 });
    expect((await claim()).status).toBe(200);

    fakeDatabase({ localToday: SECOND_DAY, sessions: 3 });
    expect((await claim()).status).toBe(403);
  });

  it("refuses a claim before the day's target is met", async () => {
    fakeDatabase({ localToday: FIRST_DAY, sessions: 2 });

    const response = await claim();

    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("CHALLENGE_NOT_COMPLETE");
  });

  it("answers 409 when today's reward was already claimed", async () => {
    fakeDatabase({ localToday: FIRST_DAY, sessions: 3, claimRows: [] });

    expect((await claim()).status).toBe(409);
  });

  it("pays the active challenge's own reward, not a flat amount", async () => {
    // Index 1's reward is 100 (see CHALLENGES in lib/dailyChallenge.js) — not the
    // old flat 150, and not index 2's 150.
    fakeDatabase({ localToday: FIRST_DAY, sessions: 3 });

    const body = await (await claim()).json();

    expect(body.credits_earned).toBe(100);
    const claimSql = pool.query.mock.calls.find(([sql]) => sql.includes("UPDATE users"))[0];
    expect(claimSql).toContain("system_credits + $2");
  });

  it("only counts sessions of at least 15 minutes toward the sessions/skills metrics", async () => {
    fakeDatabase({ localToday: FIRST_DAY, sessions: 3 });

    await claim();

    const statsSql = pool.query.mock.calls.find(([sql]) => sql.includes("AS local_today"))[0];
    expect(statsSql).toContain("credited_minutes >= 15");
  });

  it("counts sessions and stamps the claim on the player's own calendar day", async () => {
    fakeDatabase({ localToday: FIRST_DAY, sessions: 3 });

    await claim();

    const statsSql = pool.query.mock.calls.find(([sql]) => sql.includes("AS local_today"))[0];
    const claimSql = pool.query.mock.calls.find(([sql]) => sql.includes("UPDATE users"))[0];
    for (const sql of [statsSql, claimSql]) {
      expect(sql).toContain("AT TIME ZONE COALESCE(users.timezone, 'UTC')");
      expect(sql).not.toContain("CURRENT_DATE");
    }
  });
});
