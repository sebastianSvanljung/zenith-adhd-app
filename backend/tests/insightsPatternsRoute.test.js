jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));

const pool = require("../lib/db.js");
const statsRouter = require("../routes/stats.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const USER_ID = 7;

let server;
beforeAll(async () => { server = await startRouteServer(statsRouter); });
afterAll(async () => { await server.close(); });

// Answers each query by matching a fragment of its SQL, not by call order —
// the insights route runs its queries together, so their order isn't something to lean on.
function fakeDatabase({ accountTier = 1, ratedRows = [], ratedQueryFails = false } = {}) {
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes("FROM users WHERE external_id")) {
      return { rows: [{ id: USER_ID, account_tier: accountTier, timezone: "UTC", total_focus_minutes: 90 }] };
    }
    if (sql.includes("reflection_rating IS NOT NULL")) {
      if (ratedQueryFails) throw new Error('column "reflection_rating" does not exist');
      return { rows: ratedRows };
    }
    if (sql.includes("AS best_hour")) return { rows: [{ best_hour: 9, top_skill_this_month: "Logic Flow" }] };
    return { rows: [] };
  });
}

function ratedSession(startHour, rating) {
  return { rating, start_hour: startHour, skill_name: "Logic Flow", duration_minutes: 30 };
}

// Six locked-in mornings against six okay afternoons: mornings clearly stands apart.
function morningsStandOut() {
  return [
    ...Array.from({ length: 6 }, () => ratedSession(8, 1)),
    ...Array.from({ length: 6 }, () => ratedSession(14, 2)),
  ];
}

function getInsights() {
  return fetch(`${server.baseUrl}/api/stats/insights`);
}

function findQuery(fragment) {
  return pool.query.mock.calls.find(([sql]) => sql.includes(fragment));
}

beforeEach(() => {
  pool.query.mockReset();
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { console.error.mockRestore(); });

describe("GET /api/stats/insights — reflection patterns", () => {
  it("gives PRO the headline patterns and no full breakdown", async () => {
    fakeDatabase({ accountTier: 1, ratedRows: morningsStandOut() });

    const body = await (await getInsights()).json();

    expect(body.reflection_patterns.ready).toBe(true);
    expect(body.reflection_patterns.headline[0]).toMatchObject({ dimension: "time_of_day", label: "Mornings" });
    expect(body.reflection_patterns.full).toBeNull();
  });

  it("gives ELITE the full tallies as well", async () => {
    fakeDatabase({ accountTier: 2, ratedRows: morningsStandOut() });

    const body = await (await getInsights()).json();

    // Mornings and afternoons tie on sample size, so both are listed; label order breaks the tie.
    expect(body.reflection_patterns.full.time_of_day).toEqual([
      { label: "Afternoons", n: 6, locked_in: 0 },
      { label: "Mornings",   n: 6, locked_in: 6 },
    ]);
  });

  it("reports progress, and nothing else, before enough sessions are rated", async () => {
    fakeDatabase({ ratedRows: [ratedSession(8, 1), ratedSession(9, 2)] });

    const { reflection_patterns: patterns } = await (await getInsights()).json();

    expect(patterns).toMatchObject({ rated_sessions: 2, min_needed: 10, ready: false, headline: [], full: null });
  });

  it("reads a year for ELITE and 90 days for PRO, in the user's timezone", async () => {
    fakeDatabase({ accountTier: 2 });
    await getInsights();
    expect(findQuery("reflection_rating IS NOT NULL")[1]).toEqual([String(USER_ID), "UTC", 365]);

    pool.query.mockClear();
    fakeDatabase({ accountTier: 1 });
    await getInsights();
    expect(findQuery("reflection_rating IS NOT NULL")[1]).toEqual([String(USER_ID), "UTC", 90]);
  });

  it("never selects the note", async () => {
    fakeDatabase();
    await getInsights();

    expect(findQuery("reflection_rating IS NOT NULL")[0]).not.toMatch(/reflection_note/);
  });

  it("still loads Insights, with null patterns, if the pattern query fails", async () => {
    fakeDatabase({ ratedQueryFails: true });

    const response = await getInsights();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reflection_patterns).toBeNull();
    expect(body.best_hour).toBe(9);
  });

  it("turns Free away before running the pattern query", async () => {
    fakeDatabase({ accountTier: 0 });

    const response = await getInsights();

    expect(response.status).toBe(403);
    expect(findQuery("reflection_rating IS NOT NULL")).toBeUndefined();
  });
});
