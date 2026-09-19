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

describe("POST /api/tasks — linking to a Focus Together session", () => {
  const openSession = (overrides = {}) => ({
    "FROM focus_together_sessions": [{ creator_id: SELF_ID, creator_task_id: null, invitee_task_id: null, ...overrides }],
  });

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

  it("only looks at sessions that have opened, using the shared early-start window", async () => {
    fakeDatabase(openSession());

    await startTask({ focusSessionId: SESSION_ID });

    const [sql, params] = findQuery("FROM focus_together_sessions");
    expect(sql).toContain("scheduled_at <= NOW() + make_interval(mins => $3)");
    expect(sql).toContain("status = 'ACCEPTED'");
    expect(params).toEqual([SESSION_ID, SELF_ID, 15]);
  });

  it("doesn't overwrite a side that is already linked", async () => {
    fakeDatabase(openSession({ creator_task_id: 300 }));

    const response = await startTask({ focusSessionId: SESSION_ID });

    expect(response.status).toBe(201);
    expect(findQuery("SET creator_task_id")).toBeUndefined();
  });

  it("still starts the task when the session isn't found, changing nothing", async () => {
    fakeDatabase({ "FROM focus_together_sessions": [] });

    const response = await startTask({ focusSessionId: SESSION_ID });

    expect(response.status).toBe(201);
    expect(findQuery("SET creator_task_id")).toBeUndefined();
    expect(findQuery("SET invitee_task_id")).toBeUndefined();
    expect(findQuery("SET status = 'COMPLETED'")).toBeUndefined();
  });

  it("flips the session to COMPLETED only when both sides have a task", async () => {
    fakeDatabase(openSession());

    await startTask({ focusSessionId: SESSION_ID });

    const [sql, params] = findQuery("SET status = 'COMPLETED'");
    expect(sql).toContain("creator_task_id IS NOT NULL AND invitee_task_id IS NOT NULL");
    expect(params).toEqual([SESSION_ID]);
  });

  it("ignores a focusSessionId that isn't a whole number, without querying for it", async () => {
    fakeDatabase();

    const response = await startTask({ focusSessionId: "42; DROP TABLE users" });

    expect(response.status).toBe(201);
    expect(findQuery("FROM focus_together_sessions")).toBeUndefined();
  });
});
