jest.mock("../../lib/db.js", () => require("./support/testPool.js"));
jest.mock("../../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_focus" };
    next();
  },
}));
jest.mock("../../lib/clients.js", () => ({ clerkClient: {} }));
jest.mock("../../lib/realtime.js", () => ({
  pushUserPatch:     jest.fn().mockResolvedValue(undefined),
  broadcastPresence: jest.fn(),
  setPresencePaused: jest.fn(),
  presenceMap:       new Map(),
}));
jest.mock("../../analytics.js", () => ({ track: jest.fn(), identify: jest.fn(), captureException: jest.fn() }));

const pool = require("./support/testPool.js");
const { rebuildDatabase } = require("./support/rebuildDatabase.js");
const { startRouteServer } = require("../helpers/startRouteServer.js");

let server;
let userId;
let skillId;

beforeAll(async () => {
  await rebuildDatabase();
  server = await startRouteServer(require("../../routes/tasks.js"));
});

afterAll(async () => {
  await server.close();
  await pool.end();
});

beforeEach(async () => {
  await pool.query("TRUNCATE users, tasks CASCADE");
  const person = await pool.query(
    "INSERT INTO users (external_id, system_credits, total_xp) VALUES ('user_focus', 0, 0) RETURNING id",
  );
  userId = person.rows[0].id;
  const skill = await pool.query("SELECT id FROM skills WHERE name = 'Vitality'");
  skillId = skill.rows[0].id;
  await pool.query(
    "INSERT INTO user_skills (user_id, skill_id, xp, level, next_level_xp, prestige_level) VALUES ($1, $2, 0, 1, 100, 0)",
    [userId, skillId],
  );
});

// A 25 minute session whose end time passed a minute ago.
async function addEndedSession() {
  const task = await pool.query(
    `INSERT INTO tasks (user_id, title, duration_minutes, stake_amount, status, skill_id, neural_mult, created_at, deadline)
     VALUES ($1, 'Write the report', 25, 100, 'ACTIVE', $2, 1, NOW() - INTERVAL '26 minutes', NOW() - INTERVAL '1 minute')
     RETURNING id`,
    [String(userId), skillId],
  );
  return task.rows[0].id;
}

function complete(taskId) {
  return fetch(`${server.baseUrl}/api/tasks/${taskId}/complete`, { method: "POST" });
}

async function balances() {
  const result = await pool.query("SELECT total_xp, system_credits, total_focus_minutes FROM users WHERE id = $1", [userId]);
  return result.rows[0];
}

describe("completing a session in a real database", () => {
  it("pays XP and credits, trains the skill and records the minutes", async () => {
    const taskId = await addEndedSession();

    const response = await complete(taskId);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.xp_earned).toBeGreaterThan(0);
    const after = await balances();
    expect(after.total_xp).toBe(body.xp_earned);
    expect(after.system_credits).toBeGreaterThan(0);
    expect(after.total_focus_minutes).toBe(25);
    const task = await pool.query("SELECT status, credited_minutes FROM tasks WHERE id = $1", [taskId]);
    expect(task.rows[0]).toEqual({ status: "SUCCESS", credited_minutes: 25 });
    const day = await pool.query("SELECT focus_minutes FROM daily_stats WHERE user_id = $1", [userId]);
    expect(day.rows[0].focus_minutes).toBe(25);
  });

  it("pays nothing the second time", async () => {
    const taskId = await addEndedSession();
    await complete(taskId);
    const afterFirst = await balances();

    const second = await complete(taskId);

    expect(second.status).toBe(400);
    expect((await second.json()).error).toBe("TASK_ALREADY_COMPLETED");
    expect(await balances()).toEqual(afterFirst);
  });

  it("pays once when two requests arrive at the same moment", async () => {
    const taskId = await addEndedSession();

    const responses = await Promise.all([complete(taskId), complete(taskId)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 400]);
    const winner = await responses.find((response) => response.status === 200).json();
    expect((await balances()).total_xp).toBe(winner.xp_earned);
  });
});
