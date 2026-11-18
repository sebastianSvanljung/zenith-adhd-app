jest.mock("@clerk/backend", () => ({ verifyToken: jest.fn() }));
jest.mock("../analytics.js", () => ({ captureException: jest.fn() }));
jest.mock("../lib/db.js", () => ({ query: jest.fn() }));

const { verifyToken } = require("@clerk/backend");
const pool = require("../lib/db.js");
const { captureException } = require("../analytics.js");
const { requireAuth } = require("../lib/auth.js");

function fakeReq(token) {
  return { headers: token ? { authorization: `Bearer ${token}` } : {} };
}

function fakeRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

// requireAuth also looks the account up to turn banned ones away (see
// authBanCheck.test.js), so by default the fake database answers with an account in
// good standing.
beforeEach(() => {
  jest.clearAllMocks();
  pool.query.mockResolvedValue({ rows: [{ is_banned: false, ban_reason: null }] });
});

describe("requireAuth — reporting to PostHog", () => {
  it("does not report anything when the token verifies fine", async () => {
    verifyToken.mockResolvedValue({ sub: "user_123" });
    const req = fakeReq("good-token");
    const next = jest.fn();

    await requireAuth(req, fakeRes(), next);

    expect(req.auth).toEqual({ userId: "user_123" });
    expect(next).toHaveBeenCalled();
    expect(captureException).not.toHaveBeenCalled();
  });

  // This is the exact failure from the 2026-10-23 incident: every token fails
  // the same way regardless of which token it is, because the secret key
  // itself is wrong — distinct from one user's routine expired token.
  it("tags a broken CLERK_SECRET_KEY distinctly so it can be alerted on", async () => {
    const err = new Error("The provided Clerk Secret Key is invalid.");
    err.reason = "secret-key-invalid";
    verifyToken.mockRejectedValue(err);
    const res = fakeRes();

    await requireAuth(fakeReq("any-token"), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "INVALID_TOKEN" });
    expect(captureException).toHaveBeenCalledWith(err, undefined, { context: "auth_secret_key_invalid" });
  });

  it("tags a routine invalid/expired token differently, not as the systemic failure", async () => {
    const err = new Error("Token has expired");
    err.reason = "token-invalid";
    verifyToken.mockRejectedValue(err);

    await requireAuth(fakeReq("stale-token"), fakeRes(), jest.fn());

    expect(captureException).toHaveBeenCalledWith(err, undefined, { context: "auth_token_invalid" });
  });

  it("rejects with 401 and never calls verifyToken when there's no bearer header", async () => {
    const res = fakeRes();

    await requireAuth(fakeReq(null), res, jest.fn());

    expect(verifyToken).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(captureException).not.toHaveBeenCalled();
  });
});
