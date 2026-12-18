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
const NEW_TASK_ID = 500;
const PLAYER_TIMEZONE = "Europe/Helsinki";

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
// SQL. Everything the handler needs is answered by default, so a test only
// lists what it cares about.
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
    return { rows: [] }; // BEGIN and COMMIT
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

describe("POST /api/tasks — the task name", () => {
  it("refuses an empty task name and creates nothing", async () => {
    fakeDatabase();

    const response = await startTask({ taskName: "" });

    expect(response.status).toBe(400);
    expect(findQuery("INSERT INTO tasks")).toBeUndefined();
  });
});
