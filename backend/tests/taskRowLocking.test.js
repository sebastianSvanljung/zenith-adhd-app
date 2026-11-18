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
jest.mock("../analytics.js", () => ({
  track: jest.fn(),
  captureException: jest.fn(),
  identify: jest.fn(),
}));
jest.mock("../achievementService.js", () => ({ evaluateAchievements: jest.fn().mockResolvedValue([]) }));

const pool = require("../lib/db.js");
const router = require("../routes/tasks.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const TASK_ID = 900;

let server;
let client;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  client = { query: jest.fn(), release: jest.fn() };
  pool.connect.mockReset();
  pool.connect.mockResolvedValue(client);
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); });

function post(action) {
  return fetch(`${server.baseUrl}/api/tasks/${TASK_ID}/${action}`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    "{}",
  });
}

function queriesSent() {
  return client.query.mock.calls.map(([sql]) => String(sql));
}

function theTaskRead() {
  return queriesSent().find(sql => /FROM tasks/.test(sql) && /^\s*SELECT/.test(sql));
}

// Several simultaneous requests for one task each read it before any of them had
// written. The fix is to read the task row with a lock, so the second request waits
// for the first to commit and then sees what the first did. A fake database cannot
// reproduce the timing, so these tests pin the two things that make it work.
describe("every action that changes a task reads it with a row lock", () => {
  it.each(["complete", "pause", "resume", "fail"])("the %s route locks the task row it reads", async (action) => {
    client.query.mockResolvedValue({ rows: [] });

    await post(action);

    expect(theTaskRead()).toMatch(/FOR UPDATE OF tasks/);
  });

  it.each(["complete", "pause", "resume", "fail"])("the %s route takes the lock before it changes anything", async (action) => {
    client.query.mockResolvedValue({ rows: [] });

    await post(action);

    const sent = queriesSent();
    const lockIndex  = sent.findIndex(sql => /FOR UPDATE OF tasks/.test(sql));
    const writeIndex = sent.findIndex(sql => /^\s*(UPDATE|INSERT|DELETE)/i.test(sql));
    expect(lockIndex).toBeGreaterThan(-1);
    expect(writeIndex === -1 || lockIndex < writeIndex).toBe(true);
  });
});

describe("POST /api/tasks/:id/complete, a task that has already been collected", () => {
  it("turns the request away and pays nothing", async () => {
    client.query.mockImplementation(async (sql) => {
      if (/FROM tasks/.test(sql) && /^\s*SELECT/.test(sql)) {
        return { rows: [{ id: TASK_ID, status: "SUCCESS", userId: 7, deadlinePassed: true }] };
      }
      return { rows: [] };
    });

    const res = await post("complete");

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("TASK_ALREADY_COMPLETED");
    expect(queriesSent().some(sql => /^\s*(UPDATE|INSERT)/i.test(sql))).toBe(false);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
  });
});
