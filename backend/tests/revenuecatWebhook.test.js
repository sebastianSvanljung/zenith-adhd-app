jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../analytics.js", () => ({ track: jest.fn(), captureException: jest.fn(), identify: jest.fn() }));

process.env.REVENUECAT_WEBHOOK_SECRET = "hook-secret";

const pool = require("../lib/db.js");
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

describe("the other subscription events still work", () => {
  it("raises an account on a first purchase", async () => {
    await send({ type: "INITIAL_PURCHASE", app_user_id: "user_one", product_id: "org.zenithapp.mobile.pro_monthly" });

    expect(pool.query.mock.calls[0][1]).toEqual(["PRO", 1, "user_one"]);
  });

  it("returns an account to free when the subscription expires", async () => {
    await send({ type: "EXPIRATION", app_user_id: "user_one" });

    expect(pool.query.mock.calls[0][1]).toEqual(["user_one"]);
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
