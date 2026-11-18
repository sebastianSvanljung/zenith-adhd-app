jest.mock("@clerk/backend", () => ({ verifyToken: jest.fn() }));
jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../analytics.js", () => ({ captureException: jest.fn() }));

const { verifyToken } = require("@clerk/backend");
const pool = require("../lib/db.js");
const { captureException } = require("../analytics.js");
const { requireAuth } = require("../lib/auth.js");
const { allowBannedAccounts } = require("../lib/banExemption.js");

function fakeRequest(overrides = {}) {
  return { headers: { authorization: "Bearer a-token" }, ...overrides };
}

function fakeResponse() {
  const response = {};
  response.status = jest.fn().mockReturnValue(response);
  response.json   = jest.fn().mockReturnValue(response);
  return response;
}

function accountRow(row) {
  pool.query.mockResolvedValue({ rows: row ? [row] : [] });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  verifyToken.mockResolvedValue({ sub: "user_clerk_1" });
});

afterEach(() => { jest.restoreAllMocks(); });

describe("requireAuth, an account in good standing", () => {
  it("lets the request through and knows who is calling", async () => {
    accountRow({ is_banned: false, ban_reason: null });
    const request = fakeRequest();
    const next = jest.fn();

    await requireAuth(request, fakeResponse(), next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(request.auth).toEqual({ userId: "user_clerk_1" });
  });

  it("lets through a caller who has no account row yet, since they are signing up", async () => {
    accountRow(null);
    const next = jest.fn();

    await requireAuth(fakeRequest(), fakeResponse(), next);

    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe("requireAuth, a banned account", () => {
  it("is turned away with the reason it was given, before the route runs", async () => {
    accountRow({ is_banned: true, ban_reason: "Cheating" });
    const response = fakeResponse();
    const next = jest.fn();

    await requireAuth(fakeRequest(), response, next);

    expect(response.status).toHaveBeenCalledWith(403);
    expect(response.json).toHaveBeenCalledWith({ error: "USER_BANNED", reason: "Cheating" });
    expect(next).not.toHaveBeenCalled();
  });

  it("gets a plain sentence when no reason was recorded", async () => {
    accountRow({ is_banned: true, ban_reason: null });
    const response = fakeResponse();

    await requireAuth(fakeRequest(), response, jest.fn());

    expect(response.json).toHaveBeenCalledWith({ error: "USER_BANNED", reason: "Your account has been banned." });
  });

  it("looks the account up by the verified Clerk id, never by anything the client sent", async () => {
    accountRow({ is_banned: false });

    await requireAuth(fakeRequest({ body: { externalId: "someone_else" }, params: { externalId: "someone_else" } }), fakeResponse(), jest.fn());

    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("external_id = $1"), ["user_clerk_1"]);
  });
});

describe("requireAuth, a route that a banned account may still use", () => {
  it("is let through without even checking the ban, when the route opts out", async () => {
    const request = fakeRequest();
    allowBannedAccounts(request, fakeResponse(), jest.fn());
    const next = jest.fn();

    await requireAuth(request, fakeResponse(), next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("cannot be opted out of by a client sending a header or field of the same name", async () => {
    accountRow({ is_banned: true, ban_reason: "Cheating" });
    const request = fakeRequest({ headers: { authorization: "Bearer a-token", "x-allow-banned": "true" }, body: { allowBanned: true } });
    const response = fakeResponse();
    const next = jest.fn();

    await requireAuth(request, response, next);

    expect(response.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("is the delete-account route, and only that one, in the users router", () => {
    jest.isolateModules(() => {
      jest.doMock("../lib/auth.js", () => ({ requireAuth: (req, res, next) => next() }));
      jest.doMock("../lib/clients.js", () => ({ clerkClient: {} }));
      jest.doMock("../lib/realtime.js", () => ({ pushUserPatch: jest.fn() }));
      const usersRouter = require("../routes/users.js");

      const optedOut = usersRouter.stack
        .filter(layer => layer.route)
        .filter(layer => {
          const probe = { };
          layer.route.stack[0].handle(probe, {}, () => {});
          return probe.allowBanned === true;
        })
        .map(layer => `${Object.keys(layer.route.methods)[0].toUpperCase()} ${layer.route.path}`);

      expect(optedOut).toEqual(["DELETE /user/account"]);
    });
  });
});

describe("requireAuth, when something goes wrong", () => {
  it("answers 401 and never touches the database for a missing token", async () => {
    const response = fakeResponse();

    await requireAuth({ headers: {} }, response, jest.fn());

    expect(response.status).toHaveBeenCalledWith(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("answers 401 and never touches the database for a bad token", async () => {
    verifyToken.mockRejectedValue(new Error("token expired"));
    const response = fakeResponse();
    const next = jest.fn();

    await requireAuth(fakeRequest(), response, next);

    expect(response.status).toHaveBeenCalledWith(401);
    expect(response.json).toHaveBeenCalledWith({ error: "INVALID_TOKEN" });
    expect(pool.query).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("refuses the request rather than letting it through when the ban cannot be checked", async () => {
    pool.query.mockRejectedValue(new Error("connection refused"));
    const response = fakeResponse();
    const next = jest.fn();

    await requireAuth(fakeRequest(), response, next);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({ error: "DATABASE_ERROR" });
    expect(next).not.toHaveBeenCalled();
    expect(captureException).toHaveBeenCalled();
  });

  it("does not reveal the database's own message to the caller", async () => {
    pool.query.mockRejectedValue(new Error("password authentication failed for user x"));
    const response = fakeResponse();

    await requireAuth(fakeRequest(), response, jest.fn());

    expect(JSON.stringify(response.json.mock.calls)).not.toMatch(/password|authentication/i);
  });
});
