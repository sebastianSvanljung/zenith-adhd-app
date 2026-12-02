jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../analytics.js", () => ({ track: jest.fn(), captureException: jest.fn(), identify: jest.fn() }));

process.env.REVENUECAT_WEBHOOK_SECRET = "hook-secret";

const pool = require("../lib/db.js");
const { track } = require("../analytics.js");
const { revenuecatWebhookRouter } = require("../routes/webhooks.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

let server;
beforeAll(async () => { server = await startRouteServer(revenuecatWebhookRouter); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  pool.query.mockReset();
  pool.query.mockResolvedValue({ rows: [] });
  jest.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); });

function send(event, secret = "hook-secret") {
  return fetch(`${server.baseUrl}/webhooks/revenuecat`, {
    method:  "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    body:    JSON.stringify({ event, api_version: "1.0" }),
  });
}

const theUpdate = () => pool.query.mock.calls.find(([sql]) => sql.startsWith("UPDATE"));

describe("a subscription transferred to another account", () => {
  it("takes the plan away from the account it left", async () => {
    const response = await send({ type: "TRANSFER", transferred_from: ["user_old"], transferred_to: ["user_new"] });

    expect(response.status).toBe(200);
    expect(pool.query).toHaveBeenCalledTimes(1);
    const [sql, values] = pool.query.mock.calls[0];
    expect(sql).toContain("role = 'FREE'");
    expect(sql).toContain("role IN ('PRO', 'ELITE')");
    expect(values).toEqual([["user_old"]]);
  });

  it("leaves an account alone that is also on the receiving side", async () => {
    await send({ type: "TRANSFER", transferred_from: ["user_new", "anonymous_one"], transferred_to: ["user_new"] });

    expect(pool.query.mock.calls[0][1]).toEqual([["anonymous_one"]]);
  });

  it("changes nothing when nobody loses anything", async () => {
    const response = await send({ type: "TRANSFER", transferred_from: ["user_new"], transferred_to: ["user_new"] });

    expect(response.status).toBe(200);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("is refused without the list of accounts it left", async () => {
    const response = await send({ type: "TRANSFER", transferred_to: ["user_new"] });

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("is refused without the webhook secret", async () => {
    const response = await send({ type: "TRANSFER", transferred_from: ["user_old"] }, "wrong");

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });
});

function storedRoleIs(role) {
  pool.query.mockImplementation(async (sql) => (
    sql.startsWith("SELECT") ? { rows: role === null ? [] : [{ role }] } : { rows: [] }
  ));
}

const PRO_PRODUCT   = "org.zenithapp.mobile.pro_monthly";
const ELITE_PRODUCT = "org.zenithapp.mobile.elite_monthly";

describe("the plan_changed analytics event", () => {
  beforeEach(() => { track.mockClear(); });

  it("records a first subscription, with the plan reached", async () => {
    storedRoleIs("FREE");

    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_one", product_id: PRO_PRODUCT });

    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("user_one", "plan_changed", { to: "PRO", cause: "subscribed" });
  });

  it("records someone who lapsed and subscribed again, which RevenueCat sends as a renewal", async () => {
    storedRoleIs("FREE");

    await send({ type: "RENEWAL", app_user_id: "user_one", product_id: PRO_PRODUCT });

    expect(track).toHaveBeenCalledWith("user_one", "plan_changed", { to: "PRO", cause: "subscribed" });
  });

  it("records a switch with the plan moved to, not the one left", async () => {
    storedRoleIs("PRO");

    await send({ type: "PRODUCT_CHANGE", app_user_id: "user_one", product_id: PRO_PRODUCT, new_product_id: ELITE_PRODUCT });

    expect(track).toHaveBeenCalledWith("user_one", "plan_changed", { to: "ELITE", cause: "switched" });
  });

  it("records a lapsed subscription as a return to the free plan", async () => {
    storedRoleIs("PRO");

    await send({ type: "EXPIRATION", app_user_id: "user_one" });

    expect(track).toHaveBeenCalledWith("user_one", "plan_changed", { to: "FREE", cause: "ended" });
  });

  it("records nothing for a normal renewal, because the plan stays the same", async () => {
    storedRoleIs("PRO");

    await send({ type: "RENEWAL", app_user_id: "user_one", product_id: PRO_PRODUCT });

    expect(track).not.toHaveBeenCalled();
  });

  it("records nothing when the app's own sync already raised the plan", async () => {
    storedRoleIs("ELITE");

    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_one", product_id: ELITE_PRODUCT });

    expect(track).not.toHaveBeenCalled();
  });

  it("records nothing when the same delivery arrives a second time", async () => {
    storedRoleIs("FREE");
    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_one", product_id: PRO_PRODUCT });
    track.mockClear();

    storedRoleIs("PRO");
    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_one", product_id: PRO_PRODUCT });

    expect(track).not.toHaveBeenCalled();
  });

  it("records nothing for an expiry of an account that is already free", async () => {
    storedRoleIs("FREE");

    await send({ type: "EXPIRATION", app_user_id: "user_one" });

    expect(track).not.toHaveBeenCalled();
  });

  it("records nothing for an account that does not exist", async () => {
    storedRoleIs(null);

    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_unknown", product_id: PRO_PRODUCT });

    expect(track).not.toHaveBeenCalled();
  });

  it("records nothing for a sandbox purchase, but still raises the plan", async () => {
    storedRoleIs("FREE");

    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_one", product_id: PRO_PRODUCT, environment: "SANDBOX" });

    expect(track).not.toHaveBeenCalled();
    expect(theUpdate()[1]).toEqual(["PRO", 1, "user_one"]);
  });

  it("records nothing for a product it does not recognise", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    storedRoleIs("FREE");

    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_one", product_id: "some.other.product" });

    expect(track).not.toHaveBeenCalled();
  });

  it("records nothing when the plan could not be saved", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    pool.query.mockRejectedValue(new Error("database failure"));

    const response = await send({ type: "INITIAL_PURCHASE", app_user_id: "user_one", product_id: PRO_PRODUCT });

    expect(response.status).toBe(500);
    expect(track).not.toHaveBeenCalled();
  });
});

describe("the other subscription events still work", () => {
  it("raises an account on a first purchase", async () => {
    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_one", product_id: "org.zenithapp.mobile.pro_monthly" });

    expect(theUpdate()[1]).toEqual(["PRO", 1, "user_one"]);
  });

  it("returns an account to free when the subscription expires", async () => {
    await send({ type: "EXPIRATION", app_user_id: "user_one" });

    expect(theUpdate()[1]).toEqual(["user_one"]);
  });

  it("keeps the plan through a failed charge, because the subscription has not ended", async () => {
    const response = await send({ type: "BILLING_ISSUE", app_user_id: "user_one" });

    expect(response.status).toBe(200);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("keeps the plan when someone cancels, until it expires", async () => {
    await send({ type: "CANCELLATION", app_user_id: "user_one" });

    expect(pool.query).not.toHaveBeenCalled();
  });

  it("is refused without an account", async () => {
    const response = await send({ type: "RENEWAL" });

    expect(response.status).toBe(400);
  });
});
