jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../lib/clients.js", () => ({ clerkClient: {} }));
jest.mock("../lib/realtime.js", () => ({ pushUserPatch: jest.fn().mockResolvedValue(undefined) }));

const pool = require("../lib/db.js");
const router = require("../routes/users.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => { pool.query.mockReset(); });

function completeOnboarding() {
  return fetch(`${server.baseUrl}/api/onboarding/complete`, { method: "POST" });
}

describe("POST /api/onboarding/complete", () => {
  it("marks the signed-in account as having seen onboarding", async () => {
    pool.query.mockResolvedValue({ rows: [{ id: 7 }] });

    const response = await completeOnboarding();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain("SET has_seen_onboarding = true");
    expect(sql).toContain("WHERE external_id = $1");
    expect(params).toEqual(["user_test"]);
  });

  it("returns 404 when there is no such account", async () => {
    pool.query.mockResolvedValue({ rows: [] });

    const response = await completeOnboarding();

    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("USER_NOT_FOUND");
  });

  it("answers with a generic error, not the database's message, when the query fails", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    pool.query.mockRejectedValue(new Error('relation "users" is broken'));

    const response = await completeOnboarding();

    expect(response.status).toBe(500);
    expect((await response.json()).error).toBe("DATABASE_ERROR");
    consoleError.mockRestore();
  });
});
