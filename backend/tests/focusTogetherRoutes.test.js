jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../lib/push.js", () => ({ sendExpoPushToUser: jest.fn().mockResolvedValue(undefined) }));

const pool = require("../lib/db.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const router = require("../routes/focusTogether.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const SELF_ID = 7;
const FRIEND_ID = 12;
const MINUTE_MS = 60 * 1000;

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  pool.query.mockReset();
  sendExpoPushToUser.mockClear();
});

// Answers each query by matching a fragment of its SQL. The caller's own
// user lookup is always answered, so a test only lists what it cares about.
function fakeDatabase(rowsByFragment = {}) {
  const responses = { "WHERE external_id": [{ id: SELF_ID }], ...rowsByFragment };
  pool.query.mockImplementation(async (sql) => {
    for (const [fragment, rows] of Object.entries(responses)) {
      if (sql.includes(fragment)) return { rows };
    }
    throw new Error(`Unexpected query in test: ${sql}`);
  });
}

function findQuery(fragment) {
  return pool.query.mock.calls.find(([sql]) => sql.includes(fragment));
}

function inMinutes(minutes) {
  return new Date(Date.now() + minutes * MINUTE_MS).toISOString();
}

function send(method, path, body) {
  return fetch(server.baseUrl + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe("POST /api/focus-together/sessions", () => {
  const validBody = () => ({ friendUserId: FRIEND_ID, scheduledAt: inMinutes(60), durationMinutes: 30 });

  it("rejects a duration that isn't one of the allowed lengths", async () => {
    fakeDatabase();
    const response = await send("POST", "/api/focus-together/sessions", { ...validBody(), durationMinutes: 7 });
    expect(response.status).toBe(400);
  });

  it("rejects a time in the past", async () => {
    fakeDatabase();
    const response = await send("POST", "/api/focus-together/sessions", { ...validBody(), scheduledAt: inMinutes(-5) });
    expect(response.status).toBe(400);
  });

  it("rejects a time more than 14 days out", async () => {
    fakeDatabase();
    const fifteenDays = 15 * 24 * 60;
    const response = await send("POST", "/api/focus-together/sessions", { ...validBody(), scheduledAt: inMinutes(fifteenDays) });
    expect(response.status).toBe(400);
  });

  it("rejects scheduling a session with yourself", async () => {
    fakeDatabase();
    const response = await send("POST", "/api/focus-together/sessions", { ...validBody(), friendUserId: SELF_ID });
    expect(response.status).toBe(400);
  });

  it("rejects someone who isn't an accepted friend", async () => {
    fakeDatabase({ "FROM friendships": [] });
    const response = await send("POST", "/api/focus-together/sessions", validBody());
    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("NOT_FRIENDS");
  });

  it("creates a PENDING invite for a friend and notifies them", async () => {
    fakeDatabase({
      "FROM friendships": [{ id: 1 }],
      "SELECT invitee_id FROM focus_together_sessions": [],
      "INSERT INTO focus_together_sessions": [{ id: 42, scheduled_at: inMinutes(60), duration_minutes: 30, status: "PENDING" }],
      "SELECT username FROM users": [{ username: "golfer" }],
    });

    const response = await send("POST", "/api/focus-together/sessions", validBody());
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body).toMatchObject({ id: 42, durationMinutes: 30, status: "PENDING" });

    const [, insertParams] = findQuery("INSERT INTO focus_together_sessions");
    expect(insertParams[0]).toBe(SELF_ID);
    expect(insertParams[1]).toBe(FRIEND_ID);
    expect(sendExpoPushToUser).toHaveBeenCalledWith(FRIEND_ID, expect.objectContaining({ title: "Focus Together invite" }));
  });

  it("rejects a friend id that isn't a whole number, before touching the database", async () => {
    fakeDatabase();
    const response = await send("POST", "/api/focus-together/sessions", { ...validBody(), friendUserId: "abc" });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("INVALID_FRIEND_ID");
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects a second open invite to the same friend", async () => {
    fakeDatabase({
      "FROM friendships": [{ id: 1 }],
      "SELECT invitee_id FROM focus_together_sessions": [{ invitee_id: FRIEND_ID }],
    });

    const response = await send("POST", "/api/focus-together/sessions", validBody());

    expect(response.status).toBe(409);
    expect(findQuery("INSERT INTO focus_together_sessions")).toBeUndefined();
  });

  it("rejects a new invite once the caller already has 10 open ones", async () => {
    const tenOpenInvites = Array.from({ length: 10 }, (unused, index) => ({ invitee_id: 100 + index }));
    fakeDatabase({
      "FROM friendships": [{ id: 1 }],
      "SELECT invitee_id FROM focus_together_sessions": tenOpenInvites,
    });

    const response = await send("POST", "/api/focus-together/sessions", validBody());

    expect(response.status).toBe(429);
    expect((await response.json()).error).toBe("TOO_MANY_PENDING_INVITES");
    expect(findQuery("INSERT INTO focus_together_sessions")).toBeUndefined();
  });
});

describe("GET /api/focus-together/sessions", () => {
  it("describes each session from the caller's point of view", async () => {
    fakeDatabase({
      "FROM focus_together_sessions fts": [
        {
          id: 1, scheduled_at: inMinutes(30), duration_minutes: 30, status: "ACCEPTED",
          creator_id: SELF_ID, invitee_id: 9, creator_task_id: 100, invitee_task_id: null,
          creator_username: "golfer", invitee_username: "sam",
        },
        {
          id: 2, scheduled_at: inMinutes(90), duration_minutes: 60, status: "PENDING",
          creator_id: 9, invitee_id: SELF_ID, creator_task_id: null, invitee_task_id: 200,
          creator_username: "sam", invitee_username: "golfer",
        },
      ],
    });

    const response = await send("GET", "/api/focus-together/sessions");
    const { sessions } = await response.json();

    expect(sessions[0]).toMatchObject({
      id: 1, isCreator: true, partnerUserId: 9, partnerUsername: "sam",
      selfTaskId: 100, partnerTaskId: null, graceMinutes: 10, earlyStartMinutes: 15,
    });
    expect(sessions[1]).toMatchObject({
      id: 2, isCreator: false, partnerUserId: 9, partnerUsername: "sam",
      selfTaskId: 200, partnerTaskId: null,
    });
  });
});

describe("accepting and declining", () => {
  it("only lets the invitee accept, and notifies the creator", async () => {
    fakeDatabase({
      "SET status = 'ACCEPTED'": [{ creator_id: 9 }],
      "SELECT username FROM users": [{ username: "golfer" }],
    });

    const response = await send("POST", "/api/focus-together/sessions/5/accept");

    expect(response.status).toBe(200);
    const [sql, params] = findQuery("SET status = 'ACCEPTED'");
    expect(sql).toContain("invitee_id = $2");
    expect(sql).toContain("scheduled_at > NOW()");
    expect(sql).toContain("FROM friendships");
    expect(params).toEqual([5, SELF_ID]);
    expect(sendExpoPushToUser).toHaveBeenCalledWith(9, expect.objectContaining({ title: "Focus Together confirmed" }));
  });

  it("rejects a session id that isn't a whole number", async () => {
    fakeDatabase();
    const response = await send("POST", "/api/focus-together/sessions/abc/accept");
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("INVALID_SESSION_ID");
  });

  it("returns 404 when there's no pending invite for the caller to accept", async () => {
    fakeDatabase({ "SET status = 'ACCEPTED'": [] });
    const response = await send("POST", "/api/focus-together/sessions/5/accept");
    expect(response.status).toBe(404);
    expect(sendExpoPushToUser).not.toHaveBeenCalled();
  });

  it("declines a pending invite", async () => {
    fakeDatabase({ "SET status = 'DECLINED'": [{ id: 5 }] });
    const response = await send("POST", "/api/focus-together/sessions/5/decline");
    expect(response.status).toBe(200);
  });

  it("returns 404 when there's no pending invite for the caller to decline", async () => {
    fakeDatabase({ "SET status = 'DECLINED'": [] });
    const response = await send("POST", "/api/focus-together/sessions/5/decline");
    expect(response.status).toBe(404);
  });
});

describe("DELETE /api/focus-together/sessions/:id", () => {
  it.each([
    ["the creator", { creator_id: SELF_ID, invitee_id: 9 }],
    ["the invitee", { creator_id: 9, invitee_id: SELF_ID }],
  ])("lets %s cancel and notifies the other person", async (who, row) => {
    fakeDatabase({ "SET status = 'CANCELLED'": [row] });

    const response = await send("DELETE", "/api/focus-together/sessions/5");

    expect(response.status).toBe(200);
    expect(sendExpoPushToUser).toHaveBeenCalledWith(9, expect.objectContaining({ title: "Focus Together cancelled" }));
  });

  it("returns 404 when the session isn't the caller's or is already finished", async () => {
    fakeDatabase({ "SET status = 'CANCELLED'": [] });
    const response = await send("DELETE", "/api/focus-together/sessions/5");
    expect(response.status).toBe(404);
  });
});
