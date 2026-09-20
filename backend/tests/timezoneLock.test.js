jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));

const pool = require("../lib/db.js");
const router = require("../routes/pushSubscriptions.js");
const { canonicalTimezone, TIMEZONE_CHANGE_COOLDOWN_HOURS } = require("../lib/timezone.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const USER_ID = 7;
const PUSH_TOKEN = "ExponentPushToken[abc123]";

describe("canonicalTimezone", () => {
  it("accepts real timezones and returns their proper spelling", () => {
    expect(canonicalTimezone("Europe/Helsinki")).toBe("Europe/Helsinki");
    expect(canonicalTimezone("europe/helsinki")).toBe("Europe/Helsinki");
    expect(canonicalTimezone("America/Los_Angeles")).toBe("America/Los_Angeles");
    expect(canonicalTimezone("UTC")).toBe("UTC");
  });

  it.each([
    ["a made-up zone", "Mars/Olympus_Mons"],
    ["a plain word", "tomorrow"],
    ["an empty string", ""],
    ["something that looks like SQL", "UTC'; DROP TABLE users; --"],
    ["a name that is too long", "Europe/" + "A".repeat(70)],
    ["a number", 5],
    ["null", null],
    ["undefined", undefined],
  ])("rejects %s", (label, value) => {
    expect(canonicalTimezone(value)).toBeNull();
  });
});

describe("POST /api/push/register-token: the timezone the phone reports", () => {
  let server;
  let client;
  beforeAll(async () => { server = await startRouteServer(router); });
  afterAll(async () => { await server.close(); });
  beforeEach(() => {
    client = { query: jest.fn(), release: jest.fn() };
    client.query.mockImplementation(async (sql) => {
      if (sql.includes("SELECT id FROM users")) return { rows: [{ id: USER_ID }] };
      return { rows: [] };
    });
    pool.connect.mockReset();
    pool.connect.mockResolvedValue(client);
  });

  const findQuery = (fragment) => client.query.mock.calls.find(([sql]) => sql.includes(fragment));
  const register = (body) => fetch(`${server.baseUrl}/api/push/register-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: PUSH_TOKEN, ...body }),
  });

  it("stores a real timezone under its proper spelling", async () => {
    const response = await register({ timezone: "europe/helsinki" });

    expect(response.status).toBe(200);
    const [, params] = findQuery("SET timezone = $1");
    expect(params).toEqual(["Europe/Helsinki", USER_ID, TIMEZONE_CHANGE_COOLDOWN_HOURS]);
  });

  // Every rule is a condition of the one UPDATE, so nothing can slip between a check
  // and the change.
  it("puts every rule in the UPDATE itself", async () => {
    await register({ timezone: "Europe/Helsinki" });

    const [sql] = findQuery("SET timezone = $1");
    expect(sql).toContain("timezone IS DISTINCT FROM $1");                    // same value: nothing to do
    expect(sql).toContain("timezone_changed_at IS NULL");                      // never changed: accept
    expect(sql).toContain("timezone_changed_at < NOW() - make_interval(hours => $3)"); // otherwise wait out the cooldown
    expect(sql).toContain("FROM pg_timezone_names WHERE name = $1");           // one the database can use
    expect(sql).toContain("timezone_changed_at = NOW()");                      // a change restarts the cooldown
  });

  it("waits a whole day before a timezone can change again", () => {
    expect(TIMEZONE_CHANGE_COOLDOWN_HOURS).toBe(24);
  });

  it("leaves the stored timezone alone when the phone sends something that isn't one", async () => {
    const response = await register({ timezone: "Mars/Olympus_Mons" });

    expect(response.status).toBe(200);
    expect(findQuery("SET timezone = $1")).toBeUndefined();
  });

  // It used to fall back to UTC, which quietly moved the person's Neural Clock windows.
  it("leaves the stored timezone alone when the phone sends none", async () => {
    const response = await register({});

    expect(response.status).toBe(200);
    expect(findQuery("SET timezone = $1")).toBeUndefined();
  });

  it("still saves the push token when the timezone is refused", async () => {
    await register({ timezone: "Mars/Olympus_Mons" });

    expect(findQuery("INSERT INTO expo_push_tokens")).toBeDefined();
  });

  it("still rejects a bad push token", async () => {
    const response = await register({ token: "not-a-token", timezone: "Europe/Helsinki" });

    expect(response.status).toBe(400);
    expect(findQuery("SET timezone = $1")).toBeUndefined();
  });
});
