jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../lib/realtime.js", () => ({
  pushUserPatch: jest.fn().mockResolvedValue(undefined),
  presenceMap: new Map(),
  broadcastPresence: jest.fn(),
  setPresencePaused: jest.fn(),
}));
jest.mock("../lib/economy.js", () => ({
  ...jest.requireActual("../lib/economy.js"),
  getLocalHour: jest.fn(),
}));
jest.mock("../analytics.js", () => ({
  track: jest.fn(),
  captureException: jest.fn(),
  identify: jest.fn(),
}));
jest.mock("../achievementService.js", () => ({ evaluateAchievements: jest.fn().mockResolvedValue([]) }));

const pool = require("../lib/db.js");
const { getLocalHour } = require("../lib/economy.js");
const { track } = require("../analytics.js");
const router = require("../routes/tasks.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const SELF_ID = 7;
const PARTNER_ID = 9;
const NEW_TASK_ID = 500;
const PLAYER_TIMEZONE = "Europe/Helsinki";
const SESSION_ID = 42;

let server;
let client;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  client = { query: jest.fn(), release: jest.fn() };
  pool.connect.mockReset();
  pool.connect.mockResolvedValue(client);
  getLocalHour.mockReset();
  getLocalHour.mockReturnValue(14);
});

// Answers each query on the transaction client by matching a fragment of its
// SQL. Everything the handler needs before the link step is answered by
// default, so a test only lists what it cares about.
function fakeDatabase(rowsByFragment = {}) {
  const responses = {
    "SELECT id FROM users WHERE external_id": [{ id: SELF_ID }],
    "COALESCE(account_tier": [{ account_tier: 0, role: "FREE", timezone: PLAYER_TIMEZONE }],
    "SELECT COUNT(*) FROM tasks": [{ count: "0" }],
    "FROM skills": [{ id: 3, name: "Resolve" }],
    "INSERT INTO tasks": [{ id: NEW_TASK_ID }],
    ...rowsByFragment,
  };
  client.query.mockImplementation(async (sql) => {
    for (const [fragment, rows] of Object.entries(responses)) {
      if (sql.includes(fragment)) return { rows };
    }
    return { rows: [] }; // BEGIN, COMMIT, and the link UPDATEs
  });
}

function findQuery(fragment) {
  return client.query.mock.calls.find(([sql]) => sql.includes(fragment));
}

function startTask(extra = {}) {
  return fetch(`${server.baseUrl}/api/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ taskName: "Write report", durationMinutes: 30, ...extra }),
  });
}

describe("POST /api/tasks — locking the Neural Clock at the start", () => {
  it.each([
    ["REDZONE",   2,  0.5,  2000],
    ["standard",  14, 1.0,  4000],
    ["peak",      9,  1.25, 4000],
    ["hyperfocus", 23, 1.5, 4000],
  ])("stores the %s multiplier and stake decided at hour %i", async (name, hour, expectedMult, expectedStake) => {
    getLocalHour.mockReturnValue(hour);
    fakeDatabase();

    const response = await startTask();

    expect(response.status).toBe(201);
    const [, insertParams] = findQuery("INSERT INTO tasks");
    expect(insertParams[3]).toBe(expectedStake);
    expect(insertParams[6]).toBe(expectedMult);
  });

  it("asks for the hour in the player's own stored timezone", async () => {
    fakeDatabase();

    await startTask();

    expect(getLocalHour).toHaveBeenCalledWith(PLAYER_TIMEZONE);
  });
});

describe("POST /api/tasks — one active task at a time, for every tier", () => {
  it.each([
    ["FREE",  0, "FREE"],
    ["PRO",   1, "PRO"],
    ["ELITE", 2, "ELITE"],
  ])("blocks a second active task for %s", async (name, tier, role) => {
    fakeDatabase({
      "COALESCE(account_tier": [{ account_tier: tier, role, timezone: PLAYER_TIMEZONE }],
      "SELECT COUNT(*) FROM tasks": [{ count: "1" }],
    });

    const response = await startTask();
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toMatchObject({ error: "TASK LIMIT REACHED" });
    expect(findQuery("INSERT INTO tasks")).toBeUndefined();
    expect(track).toHaveBeenCalledWith("user_test", "second_task_blocked", { tier });
  });

  it("never blocks an ADMIN regardless of stored tier", async () => {
    fakeDatabase({
      "COALESCE(account_tier": [{ account_tier: 0, role: "ADMIN", timezone: PLAYER_TIMEZONE }],
      "SELECT COUNT(*) FROM tasks": [{ count: "50" }],
    });

    const response = await startTask();

    expect(response.status).toBe(201);
  });
});

describe("POST /api/tasks — starting a scheduled Focus Together session", () => {
  // What the lock query returns for a session that has opened and that this
  // user hasn't started yet.
  const openSession = (overrides = {}) => ({
    "FROM focus_together_sessions": [{
      creator_id: SELF_ID, creator_task_id: null, invitee_task_id: null, is_open: true,
      skill_name: "Environment", task_title: "Clear your desk", ...overrides,
    }],
  });
  const callIndex = (fragment) => client.query.mock.calls.findIndex(([sql]) => sql.includes(fragment));

  // A rejected start must leave nothing behind: no task, no link, and the
  // transaction rolled back so the row lock is released.
  function expectNothingCreated() {
    expect(findQuery("INSERT INTO tasks")).toBeUndefined();
    expect(findQuery("SET creator_task_id")).toBeUndefined();
    expect(findQuery("SET invitee_task_id")).toBeUndefined();
    expect(findQuery("ROLLBACK")).toBeDefined();
    expect(findQuery("COMMIT")).toBeUndefined();
  }

  it("links the creator's new task to the creator's side of the session", async () => {
    fakeDatabase(openSession());

    const response = await startTask({ focusSessionId: SESSION_ID });

    expect(response.status).toBe(201);
    const [sql, params] = findQuery("SET creator_task_id");
    expect(sql).toContain("creator_task_id = $1");
    expect(params).toEqual([NEW_TASK_ID, SESSION_ID]);
    expect(findQuery("SET invitee_task_id")).toBeUndefined();
  });

  it("links the invitee's new task to the invitee's side", async () => {
    fakeDatabase(openSession({ creator_id: PARTNER_ID }));

    await startTask({ focusSessionId: SESSION_ID });

    expect(findQuery("SET invitee_task_id")[1]).toEqual([NEW_TASK_ID, SESSION_ID]);
    expect(findQuery("SET creator_task_id")).toBeUndefined();
  });

  it("flips the session to COMPLETED only when both sides have a task", async () => {
    fakeDatabase(openSession());

    await startTask({ focusSessionId: SESSION_ID });

    const [sql, params] = findQuery("SET status = 'COMPLETED'");
    expect(sql).toContain("creator_task_id IS NOT NULL AND invitee_task_id IS NOT NULL");
    expect(params).toEqual([SESSION_ID]);
  });

  // The phone's clock is never consulted: whether the session has opened is decided
  // by the database's NOW(), with a little slack for clock differences.
  it("decides whether the session has opened on the database's clock", async () => {
    fakeDatabase(openSession());

    await startTask({ focusSessionId: SESSION_ID });

    const [sql, params] = findQuery("FROM focus_together_sessions");
    expect(sql).toContain("scheduled_at <= NOW() + make_interval(mins => $3)");
    expect(sql).toContain("FOR UPDATE");
    expect(params).toEqual([SESSION_ID, SELF_ID, 2]); // opens at the scheduled time (0 min early) + 2 min slack
  });

  // Two requests for the same session (a double tap, or the automatic start racing a
  // manual one) can only be told apart if the second waits on the first's lock. The lock
  // has to be taken before the task is inserted, not after.
  it("takes the session lock before creating the task", async () => {
    fakeDatabase(openSession());

    await startTask({ focusSessionId: SESSION_ID });

    expect(callIndex("FROM focus_together_sessions")).toBeGreaterThan(-1);
    expect(callIndex("FROM focus_together_sessions")).toBeLessThan(callIndex("INSERT INTO tasks"));
  });

  it("refuses a second start of a session this user already started", async () => {
    fakeDatabase(openSession({ creator_task_id: 300 }));

    const response = await startTask({ focusSessionId: SESSION_ID });

    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("FOCUS_SESSION_ALREADY_STARTED");
    expectNothingCreated();
  });

  it("refuses a start before the session has opened", async () => {
    fakeDatabase(openSession({ is_open: false }));

    const response = await startTask({ focusSessionId: SESSION_ID });

    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("FOCUS_SESSION_NOT_OPEN");
    expectNothingCreated();
  });

  it("refuses a scheduled start while another session is running", async () => {
    fakeDatabase({ ...openSession(), "SELECT 1 FROM tasks": [{ "?column?": 1 }] });

    const response = await startTask({ focusSessionId: SESSION_ID });

    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("ANOTHER_SESSION_RUNNING");
    expectNothingCreated();
  });

  it("only counts the caller's own ACTIVE tasks as running", async () => {
    fakeDatabase(openSession());

    await startTask({ focusSessionId: SESSION_ID });

    const [sql, params] = findQuery("SELECT 1 FROM tasks");
    expect(sql).toContain("user_id = $1 AND status = 'ACTIVE'");
    expect(params).toEqual([SELF_ID]);
  });

  it("refuses a session that isn't found, isn't accepted, or belongs to someone else", async () => {
    fakeDatabase({ "FROM focus_together_sessions": [] });

    const response = await startTask({ focusSessionId: SESSION_ID });

    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("FOCUS_SESSION_NOT_FOUND");
    expectNothingCreated();
  });

  it("refuses a focusSessionId that isn't a whole number, without querying for it", async () => {
    fakeDatabase();

    const response = await startTask({ focusSessionId: "42; DROP TABLE users" });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("INVALID_FOCUS_SESSION");
    expect(findQuery("FROM focus_together_sessions")).toBeUndefined();
    expectNothingCreated();
  });

  // Nothing above may leak into ordinary sessions: someone with a running task (a PRO
  // user with several slots) can still start a normal one.
  it("leaves an ordinary session alone: no session lock, and running tasks aren't counted", async () => {
    fakeDatabase({ "SELECT 1 FROM tasks": [{ "?column?": 1 }] });

    const response = await startTask();

    expect(response.status).toBe(201);
    expect(findQuery("FOR UPDATE")).toBeUndefined();
    expect(findQuery("SELECT 1 FROM tasks")).toBeUndefined();
  });

  it("treats a null focusSessionId as no scheduled session", async () => {
    fakeDatabase();

    const response = await startTask({ focusSessionId: null });

    expect(response.status).toBe(201);
    expect(findQuery("FOR UPDATE")).toBeUndefined();
  });

  // The title and skill belong to the session's shared assignment. Anything the
  // phone sends for them is ignored, so both people always start on the same thing.
  it("uses the session's title and skill, not the ones the phone sends", async () => {
    fakeDatabase(openSession());

    const response = await startTask({ focusSessionId: SESSION_ID, taskName: "typed by the client", skillName: "Vitality" });

    expect(response.status).toBe(201);
    const [, insertParams] = findQuery("INSERT INTO tasks");
    expect(insertParams[1]).toBe("Clear your desk");
    expect(findQuery("FROM skills")[1]).toEqual(["Environment"]);
  });

  it("needs no task name from the phone for a scheduled start", async () => {
    fakeDatabase(openSession());

    const response = await startTask({ focusSessionId: SESSION_ID, taskName: undefined });

    expect(response.status).toBe(201);
    expect(findQuery("INSERT INTO tasks")[1][1]).toBe("Clear your desk");
  });

  // A session accepted before assignments existed has none stored.
  it("falls back to a plain title and the default skill for a session with no assignment", async () => {
    fakeDatabase(openSession({ skill_name: null, task_title: null }));

    const response = await startTask({ focusSessionId: SESSION_ID, taskName: undefined });

    expect(response.status).toBe(201);
    expect(findQuery("INSERT INTO tasks")[1][1]).toBe("Focus Together");
    expect(findQuery("FROM skills")[1]).toEqual(["Resolve"]);
  });

  it("still requires a task name for an ordinary session", async () => {
    fakeDatabase();

    const response = await startTask({ taskName: "" });

    expect(response.status).toBe(400);
    expect(findQuery("INSERT INTO tasks")).toBeUndefined();
  });
});

describe("POST /api/tasks — starting your own session while a scheduled one is about to begin", () => {
  const startingSoon = { "SELECT 1 FROM focus_together_sessions": [{ "?column?": 1 }] };

  it("refuses an ordinary start, and creates nothing", async () => {
    fakeDatabase(startingSoon);

    const response = await startTask();

    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.error).toBe("SCHEDULED_SESSION_STARTING");
    expect(body.message).toContain("Focus Together");
    expect(findQuery("INSERT INTO tasks")).toBeUndefined();
    expect(findQuery("ROLLBACK")).toBeDefined();
    expect(findQuery("COMMIT")).toBeUndefined();
  });

  it("lets an ordinary start through when nothing is about to begin", async () => {
    fakeDatabase();

    const response = await startTask();

    expect(response.status).toBe(201);
  });

  // The rule is: an accepted session this person hasn't started, from 5 minutes before
  // its start until the start itself, judged on the database's clock.
  it("looks for an accepted, not-yet-started session from 5 minutes before until the start time", async () => {
    fakeDatabase();

    await startTask();

    const [sql, params] = findQuery("SELECT 1 FROM focus_together_sessions");
    expect(sql).toContain("status = 'ACCEPTED'");
    expect(sql).toContain("creator_id = $1 AND creator_task_id IS NULL");   // as the creator, not yet started
    expect(sql).toContain("invitee_id = $1 AND invitee_task_id IS NULL");   // as the invitee, not yet started
    expect(sql).toContain("scheduled_at >  NOW()");                          // not once the start time has passed
    expect(sql).toContain("scheduled_at <= NOW() + make_interval(mins => $2::int)"); // 5 minutes before
    expect(sql).not.toContain("NOW() - ");                                   // no tail after the start
    expect(params).toEqual([SELF_ID, 5]);
  });

  // Starting the scheduled session itself is the whole point of the window.
  it("never blocks the scheduled start itself", async () => {
    fakeDatabase({
      "FROM focus_together_sessions": [{
        creator_id: SELF_ID, creator_task_id: null, invitee_task_id: null, is_open: true,
        skill_name: "Environment", task_title: "Clear your desk",
      }],
    });

    const response = await startTask({ focusSessionId: SESSION_ID });

    expect(response.status).toBe(201);
    expect(findQuery("SELECT 1 FROM focus_together_sessions")).toBeUndefined();
  });
});
