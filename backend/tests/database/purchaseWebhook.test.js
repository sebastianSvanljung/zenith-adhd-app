jest.mock("../../lib/db.js", () => require("./support/testPool.js"));
jest.mock("../../analytics.js", () => ({ track: jest.fn(), identify: jest.fn(), captureException: jest.fn() }));

process.env.REVENUECAT_WEBHOOK_SECRET = "hook-secret";

const pool = require("./support/testPool.js");
const { track } = require("../../analytics.js");
const { rebuildDatabase } = require("./support/rebuildDatabase.js");
const { startRouteServer } = require("../helpers/startRouteServer.js");

const PRO_PRODUCT   = "org.zenithapp.mobile.pro_monthly";
const ELITE_PRODUCT = "org.zenithapp.mobile.elite_monthly";

let server;

beforeAll(async () => {
  await rebuildDatabase();
  await pool.query("INSERT INTO users (external_id) VALUES ('user_buyer'), ('user_bystander')");
  const { revenuecatWebhookRouter } = require("../../routes/webhooks.js");
  server = await startRouteServer(revenuecatWebhookRouter);
  jest.spyOn(console, "log").mockImplementation(() => {});
});

afterAll(async () => {
  await server.close();
  await pool.end();
});

beforeEach(() => { track.mockClear(); });

function send(event) {
  return fetch(`${server.baseUrl}/webhooks/revenuecat`, {
    method:  "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer hook-secret" },
    body:    JSON.stringify({ event }),
  });
}

async function planOf(externalId) {
  const result = await pool.query("SELECT role, account_tier FROM users WHERE external_id = $1", [externalId]);
  return result.rows[0];
}

describe("subscription changes in a real database", () => {
  it("gives the buyer, and only the buyer, the plan they bought", async () => {
    const response = await send({ type: "INITIAL_PURCHASE", app_user_id: "user_buyer", product_id: PRO_PRODUCT });

    expect(response.status).toBe(200);
    expect(await planOf("user_buyer")).toEqual({ role: "PRO", account_tier: 1 });
    expect(await planOf("user_bystander")).toEqual({ role: "FREE", account_tier: 0 });
    expect(track).toHaveBeenCalledWith("user_buyer", "plan_changed", { to: "PRO", cause: "subscribed" });
  });

  it("moves the buyer to the plan they switched to", async () => {
    await send({ type: "PRODUCT_CHANGE", app_user_id: "user_buyer", product_id: PRO_PRODUCT, new_product_id: ELITE_PRODUCT });

    expect(await planOf("user_buyer")).toEqual({ role: "ELITE", account_tier: 2 });
    expect(track).toHaveBeenCalledWith("user_buyer", "plan_changed", { to: "ELITE", cause: "switched" });
  });

  it("takes the plan away from the account it was transferred from", async () => {
    await send({ type: "TRANSFER", transferred_from: ["user_buyer"], transferred_to: ["user_bystander"] });

    expect(await planOf("user_buyer")).toEqual({ role: "FREE", account_tier: 0 });
  });

  it("returns an expired subscription to the free plan", async () => {
    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_buyer", product_id: PRO_PRODUCT });
    track.mockClear();

    await send({ type: "EXPIRATION", app_user_id: "user_buyer" });

    expect(await planOf("user_buyer")).toEqual({ role: "FREE", account_tier: 0 });
    expect(track).toHaveBeenCalledWith("user_buyer", "plan_changed", { to: "FREE", cause: "ended" });
  });
});
