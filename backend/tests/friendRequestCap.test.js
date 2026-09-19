jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));

const pool = require("../lib/db.js");
const router = require("../routes/social.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const SELF_ID = 7;
const OTHER_ID = 12;

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => { pool.query.mockReset(); });

// Answers each query by matching a fragment of its SQL, so a test states what
// the database "contains" without depending on the order the handler asks.
function fakeDatabase({ pendingCount, reverseRequestExists, alreadyFriends = false }) {
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes("WHERE external_id")) return { rows: [{ id: SELF_ID }] };
    if (sql.includes("has_set_username = true")) return { rows: [{ id: OTHER_ID }] };
    if (sql.includes("WHERE invite_code")) return { rows: [{ id: OTHER_ID, username: "sam" }] };
    if (sql.includes("SELECT 1 FROM friendships")) return { rows: alreadyFriends ? [{ "?column?": 1 }] : [] };
    if (sql.includes("UPDATE friendships")) {
      return { rows: reverseRequestExists ? [{ id: 3, status: "ACCEPTED" }] : [] };
    }
    if (sql.includes("AS count")) return { rows: [{ count: String(pendingCount) }] };
    if (sql.includes("INSERT INTO friendships")) return { rows: [{ id: 99, status: "PENDING" }] };
    throw new Error(`Unexpected query in test: ${sql}`);
  });
}

function sqlWasRun(fragment) {
  return pool.query.mock.calls.some(([sql]) => sql.includes(fragment));
}

function post(path, body) {
  return fetch(server.baseUrl + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe.each([
  ["POST /api/friends/request", "/api/friends/request", { userId: OTHER_ID }],
  ["POST /api/friends/redeem-invite", "/api/friends/redeem-invite", { code: "ABC123" }],
])("%s pending-request cap", (name, path, body) => {
  it("allows a new request at 49 pending", async () => {
    fakeDatabase({ pendingCount: 49, reverseRequestExists: false });

    const response = await post(path, body);

    expect(response.status).toBe(201);
    expect(sqlWasRun("INSERT INTO friendships")).toBe(true);
  });

  it("blocks a new request at 50 pending and never inserts", async () => {
    fakeDatabase({ pendingCount: 50, reverseRequestExists: false });

    const response = await post(path, body);

    expect(response.status).toBe(429);
    expect((await response.json()).error).toBe("TOO_MANY_PENDING_REQUESTS");
    expect(sqlWasRun("INSERT INTO friendships")).toBe(false);
  });

  it("still completes a mutual request at 50 pending, without counting", async () => {
    fakeDatabase({ pendingCount: 50, reverseRequestExists: true });

    const response = await post(path, body);

    expect(response.status).toBe(200);
    expect(sqlWasRun("AS count")).toBe(false);
    expect(sqlWasRun("INSERT INTO friendships")).toBe(false);
  });

  it("refuses with ALREADY_FRIENDS when they're already friends, and never inserts", async () => {
    fakeDatabase({ pendingCount: 0, reverseRequestExists: false, alreadyFriends: true });

    const response = await post(path, body);

    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("ALREADY_FRIENDS");
    expect(sqlWasRun("INSERT INTO friendships")).toBe(false);
  });
});
