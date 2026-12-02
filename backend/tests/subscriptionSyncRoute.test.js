jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../lib/realtime.js", () => ({ pushUserPatch: jest.fn().mockResolvedValue(undefined) }));
jest.mock("../analytics.js", () => ({ track: jest.fn(), captureException: jest.fn(), identify: jest.fn() }));
jest.mock("../achievementService.js", () => ({ evaluateAchievements: jest.fn().mockResolvedValue([]) }));

process.env.REVENUECAT_SECRET_KEY = "test-secret";

const pool = require("../lib/db.js");
const { track } = require("../analytics.js");
const router = require("../routes/subscription.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const realFetch = global.fetch;
const NEXT_MONTH = "2100-01-01T00:00:00Z";
const LAST_MONTH = "2000-01-01T00:00:00Z";

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
afterEach(() => { jest.restoreAllMocks(); });

function arrange({ currentTier = 0, currentRole = "FREE", entitlements }) {
  pool.query.mockReset();
  pool.query.mockImplementation(async (sql) => (sql.includes("SELECT COALESCE(role")
    ? { rows: [{ role: currentRole, account_tier: currentTier }] }
    : { rows: [] }));
  jest.spyOn(global, "fetch").mockImplementation((url, options) => (String(url).startsWith("https://api.revenuecat.com")
    ? Promise.resolve({ ok: true, json: async () => ({ subscriber: { entitlements } }) })
    : realFetch(url, options)));
}

async function sync() {
  const response = await fetch(`${server.baseUrl}/subscription/sync`, { method: "POST" });
  return response.json();
}

const updates = () => pool.query.mock.calls.filter(([sql]) => sql.startsWith("UPDATE users SET role"));

describe("POST /subscription/sync", () => {
  it.each([
    ["pro",   "PRO",   1],
    ["elite", "ELITE", 2],
    ["PRO",   "PRO",   1],
  ])("upgrades for an active entitlement named %s", async (name, role, tier) => {
    arrange({ entitlements: { [name]: { expires_date: NEXT_MONTH } } });

    expect(await sync()).toEqual({ role, account_tier: tier });
    expect(updates()[0][1]).toEqual([role, tier, "user_test"]);
  });

  it("takes the higher plan when both are active", async () => {
    arrange({ entitlements: { pro: { expires_date: NEXT_MONTH }, elite: { expires_date: NEXT_MONTH } } });

    expect(await sync()).toEqual({ role: "ELITE", account_tier: 2 });
  });

  it("ignores an entitlement that has expired", async () => {
    arrange({ entitlements: { pro: { expires_date: LAST_MONTH } } });

    expect(await sync()).toEqual({ role: "FREE", account_tier: 0 });
  });

  it("never moves anyone down", async () => {
    arrange({ currentRole: "ELITE", currentTier: 2, entitlements: {} });

    expect(await sync()).toEqual({ role: "ELITE", account_tier: 2 });
    expect(updates()).toHaveLength(0);
  });
});

describe("POST /subscription/sync — the plan_changed analytics event", () => {
  beforeEach(() => { track.mockClear(); });

  it("records an upgrade from the free plan", async () => {
    arrange({ entitlements: { pro: { expires_date: NEXT_MONTH } } });

    await sync();

    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("user_test", "plan_changed", { to: "PRO", cause: "subscribed" });
  });

  it("records a move from PRO to ELITE as a switch", async () => {
    arrange({ currentRole: "PRO", currentTier: 1, entitlements: { elite: { expires_date: NEXT_MONTH } } });

    await sync();

    expect(track).toHaveBeenCalledWith("user_test", "plan_changed", { to: "ELITE", cause: "switched" });
  });

  it("records nothing when the plan is already right, as after a second tap on Restore", async () => {
    arrange({ currentRole: "PRO", currentTier: 1, entitlements: { pro: { expires_date: NEXT_MONTH } } });

    await sync();

    expect(track).not.toHaveBeenCalled();
  });

  it("records nothing when nobody has a plan to raise", async () => {
    arrange({ entitlements: {} });

    await sync();

    expect(track).not.toHaveBeenCalled();
  });
});
