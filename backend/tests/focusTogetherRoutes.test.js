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
const { FOCUS_TASKS } = require("../lib/focusTogetherTasks.js");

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
          skill_name: "Environment", task_title: "Clear your desk", reroll_count: 1,
          creator_username: "golfer", invitee_username: "sam",
        },
        {
          id: 2, scheduled_at: inMinutes(90), duration_minutes: 60, status: "PENDING",
          creator_id: 9, invitee_id: SELF_ID, creator_task_id: null, invitee_task_id: 200,
          skill_name: null, task_title: null, reroll_count: 0,
          creator_username: "sam", invitee_username: "golfer",
        },
      ],
    });

    const response = await send("GET", "/api/focus-together/sessions");
    const { sessions } = await response.json();

    expect(sessions[0]).toMatchObject({
      id: 1, isCreator: true, partnerUserId: 9, partnerUsername: "sam",
      selfTaskId: 100, partnerTaskId: null, graceMinutes: 10, earlyStartMinutes: 0,
    });
    expect(sessions[1]).toMatchObject({
      id: 2, isCreator: false, partnerUserId: 9, partnerUsername: "sam",
      selfTaskId: 200, partnerTaskId: null,
    });
  });

  it("shows the shared assignment and how many re-rolls are left", async () => {
    fakeDatabase({
      "FROM focus_together_sessions fts": [
        {
          id: 1, scheduled_at: inMinutes(30), duration_minutes: 30, status: "ACCEPTED",
          creator_id: SELF_ID, invitee_id: 9, creator_task_id: null, invitee_task_id: null,
          skill_name: "Environment", task_title: "Clear your desk", reroll_count: 1,
          creator_username: "golfer", invitee_username: "sam",
        },
        {
          id: 2, scheduled_at: inMinutes(90), duration_minutes: 60, status: "PENDING",
          creator_id: 9, invitee_id: SELF_ID, creator_task_id: null, invitee_task_id: null,
          skill_name: null, task_title: null, reroll_count: 0,
          creator_username: "sam", invitee_username: "golfer",
        },
      ],
    });

    const { sessions } = await (await send("GET", "/api/focus-together/sessions")).json();

    expect(sessions[0]).toMatchObject({
      skillName: "Environment", taskTitle: "Clear your desk", rerollsLeft: 2, rerollCutoffMinutes: 2,
      startLockMinutes: 5,
    });
    // An invite nobody has accepted yet has no assignment.
    expect(sessions[1]).toMatchObject({ skillName: null, taskTitle: null, rerollsLeft: 3 });
  });

  it("never shows a negative number of re-rolls left", async () => {
    fakeDatabase({
      "FROM focus_together_sessions fts": [{
        id: 1, scheduled_at: inMinutes(30), duration_minutes: 30, status: "ACCEPTED",
        creator_id: SELF_ID, invitee_id: 9, creator_task_id: null, invitee_task_id: null,
        skill_name: "Resolve", task_title: "Finish something half done", reroll_count: 5,
        creator_username: "golfer", invitee_username: "sam",
      }],
    });

    const { sessions } = await (await send("GET", "/api/focus-together/sessions")).json();

    expect(sessions[0].rerollsLeft).toBe(0);
  });

  // The app counts down against this instead of the phone's clock, so a phone set
  // minutes fast or slow still reaches 0:00 when the server does.
  it("returns the database's clock, read in the same query as the user lookup", async () => {
    const serverNow = "2026-09-20T11:08:00.000Z";
    fakeDatabase({
      "WHERE external_id": [{ id: SELF_ID, server_now: serverNow }],
      "FROM focus_together_sessions fts": [],
    });

    const response = await send("GET", "/api/focus-together/sessions");
    const body = await response.json();

    expect(body.serverNow).toBe(serverNow);
    expect(findQuery("NOW() AS server_now")).toBeDefined();
  });

  describe("the off switch for starting by itself", () => {
    const original = process.env.FOCUS_TOGETHER_AUTOSTART;
    afterEach(() => {
      if (original === undefined) delete process.env.FOCUS_TOGETHER_AUTOSTART;
      else process.env.FOCUS_TOGETHER_AUTOSTART = original;
    });

    const listSessions = async () => {
      fakeDatabase({ "FROM focus_together_sessions fts": [] });
      return (await send("GET", "/api/focus-together/sessions")).json();
    };

    it("is on unless the server says otherwise", async () => {
      delete process.env.FOCUS_TOGETHER_AUTOSTART;
      expect((await listSessions()).autoStartEnabled).toBe(true);
    });

    it("is turned off for everyone by FOCUS_TOGETHER_AUTOSTART=false", async () => {
      process.env.FOCUS_TOGETHER_AUTOSTART = "false";
      expect((await listSessions()).autoStartEnabled).toBe(false);
    });
  });
});

describe("re-rolling the shared assignment", () => {
  const rerolled = { creator_id: SELF_ID, invitee_id: 9, reroll_count: 1 };

  it("changes the skill and task, and tells the other person", async () => {
    fakeDatabase({
      "SELECT skill_name FROM focus_together_sessions": [{ skill_name: "Resolve" }],
      "SET skill_name": [rerolled],
      "SELECT username FROM users": [{ username: "golfer" }],
    });

    const response = await send("POST", "/api/focus-together/sessions/5/reroll");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(FOCUS_TASKS[body.skillName]).toContain(body.taskTitle);
    expect(body.rerollsLeft).toBe(2);
    expect(sendExpoPushToUser).toHaveBeenCalledWith(9, expect.objectContaining({
      title: "Focus Together changed",
      body: expect.stringContaining(body.taskTitle),
    }));
  });

  it("always lands on a different skill than the current one", async () => {
    fakeDatabase({
      "SELECT skill_name FROM focus_together_sessions": [{ skill_name: "Resolve" }],
      "SET skill_name": [rerolled],
      "SELECT username FROM users": [{ username: "golfer" }],
    });

    await send("POST", "/api/focus-together/sessions/5/reroll");

    const [, params] = findQuery("SET skill_name");
    expect(params[2]).not.toBe("Resolve");
  });

  // Every rule is a condition of the one UPDATE, so checking and changing happen
  // together and two simultaneous re-rolls can't both pass the cap.
  it("puts every rule in the UPDATE itself", async () => {
    fakeDatabase({
      "SELECT skill_name FROM focus_together_sessions": [{ skill_name: "Resolve" }],
      "SET skill_name": [rerolled],
      "SELECT username FROM users": [{ username: "golfer" }],
    });

    await send("POST", "/api/focus-together/sessions/5/reroll");

    const [sql, params] = findQuery("SET skill_name");
    expect(sql).toContain("(creator_id = $2 OR invitee_id = $2)");            // a participant
    expect(sql).toContain("status = 'ACCEPTED'");                              // accepted only
    expect(sql).toContain("creator_task_id IS NULL AND invitee_task_id IS NULL"); // nobody has started
    expect(sql).toContain("reroll_count < $5");                                // under the cap
    expect(sql).toContain("scheduled_at > NOW() + make_interval(mins => $6)"); // not in the last minutes, on the database's clock
    expect(params.slice(4)).toEqual([3, 2]); // at most 3 re-rolls, locked 2 minutes before the start
  });

  it("refuses with a clear code when no re-roll is allowed any more", async () => {
    fakeDatabase({
      "SELECT skill_name FROM focus_together_sessions": [{ skill_name: "Resolve" }],
      "SET skill_name": [],
    });

    const response = await send("POST", "/api/focus-together/sessions/5/reroll");

    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("REROLL_NOT_AVAILABLE");
    expect(sendExpoPushToUser).not.toHaveBeenCalled();
  });

  it("returns 404 for a session the caller isn't part of, without changing anything", async () => {
    fakeDatabase({ "SELECT skill_name FROM focus_together_sessions": [] });

    const response = await send("POST", "/api/focus-together/sessions/5/reroll");

    expect(response.status).toBe(404);
    expect(findQuery("SET skill_name")).toBeUndefined();
  });

  it("rejects a session id that isn't a whole number", async () => {
    fakeDatabase();

    const response = await send("POST", "/api/focus-together/sessions/abc/reroll");

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("INVALID_SESSION_ID");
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
    expect(params).toEqual([5, SELF_ID, expect.any(String), expect.any(String)]);
    expect(sendExpoPushToUser).toHaveBeenCalledWith(9, expect.objectContaining({ title: "Focus Together confirmed" }));
  });

  // The assignment is picked once, here, so both people get the same one.
  it("gives the session one assignment: a skill and a task that belongs to it", async () => {
    fakeDatabase({
      "SET status = 'ACCEPTED'": [{ creator_id: 9 }],
      "SELECT username FROM users": [{ username: "golfer" }],
    });

    await send("POST", "/api/focus-together/sessions/5/accept");

    const [sql, params] = findQuery("SET status = 'ACCEPTED'");
    const [, , skillName, taskTitle] = params;
    expect(sql).toContain("skill_name = $3, task_title = $4");
    expect(FOCUS_TASKS[skillName]).toContain(taskTitle);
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

  // A friend who has already started is mid-session; a "cancelled" notice would only confuse
  // them, and cancelling doesn't touch their session.
  it.each([
    ["the creator cancels", { creator_id: SELF_ID, invitee_id: 9, creator_task_id: null, invitee_task_id: 300 }],
    ["the invitee cancels", { creator_id: 9, invitee_id: SELF_ID, creator_task_id: 300, invitee_task_id: null }],
  ])("sends no push when the other person has already started (%s)", async (who, row) => {
    fakeDatabase({ "SET status = 'CANCELLED'": [row] });

    const response = await send("DELETE", "/api/focus-together/sessions/5");

    expect(response.status).toBe(200);
    expect(sendExpoPushToUser).not.toHaveBeenCalled();
  });

  it("still notifies the other person when only the person cancelling has started", async () => {
    fakeDatabase({ "SET status = 'CANCELLED'": [
      { creator_id: SELF_ID, invitee_id: 9, creator_task_id: 300, invitee_task_id: null },
    ] });

    await send("DELETE", "/api/focus-together/sessions/5");

    expect(sendExpoPushToUser).toHaveBeenCalledWith(9, expect.objectContaining({ title: "Focus Together cancelled" }));
  });

  it("returns 404 when the session isn't the caller's or is already finished", async () => {
    fakeDatabase({ "SET status = 'CANCELLED'": [] });
    const response = await send("DELETE", "/api/focus-together/sessions/5");
    expect(response.status).toBe(404);
  });
});
