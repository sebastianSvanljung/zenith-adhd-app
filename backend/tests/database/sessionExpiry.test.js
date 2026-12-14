jest.mock("../../lib/db.js", () => require("./support/testPool.js"));
jest.mock("../../lib/realtime.js", () => ({ pushUserPatch: jest.fn().mockResolvedValue(undefined) }));
jest.mock("../../lib/push.js", () => ({ sendExpoPushToUser: jest.fn().mockResolvedValue(undefined) }));
jest.mock("../../analytics.js", () => ({ captureException: jest.fn() }));

let mockRunExpiry;
jest.mock("node-cron", () => ({ schedule: (expression, job) => { mockRunExpiry = job; } }));

const pool = require("./support/testPool.js");
const { rebuildDatabase } = require("./support/rebuildDatabase.js");
const { registerSessionExpiry } = require("../../cron/sessionExpiry.js");

let userId;

beforeAll(async () => {
  await rebuildDatabase();
  registerSessionExpiry();
  jest.spyOn(console, "log").mockImplementation(() => {});
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await pool.query("TRUNCATE users, tasks CASCADE");
  const person = await pool.query("INSERT INTO users (external_id) VALUES ('user_focus') RETURNING id");
  userId = person.rows[0].id;
});

async function statusAfterExpiry({ minutesPastDeadline, paused }) {
  const task = await pool.query(
    `INSERT INTO tasks (user_id, title, duration_minutes, stake_amount, status, deadline, paused_at)
     VALUES ($1, 'Write the report', 25, 100, 'ACTIVE',
             NOW() - make_interval(mins => $2::int),
             CASE WHEN $3::boolean THEN NOW() - make_interval(mins => $2::int + 1) END)
     RETURNING id`,
    [String(userId), minutesPastDeadline, paused],
  );

  await mockRunExpiry();

  const result = await pool.query("SELECT status FROM tasks WHERE id = $1", [task.rows[0].id]);
  return result.rows[0].status;
}

describe("expiring unclaimed sessions in a real database", () => {
  it("fails a running session 30 minutes after it ended", async () => {
    expect(await statusAfterExpiry({ minutesPastDeadline: 31, paused: false })).toBe("FAILED");
  });

  it("leaves a paused session alone while its pause could still be running", async () => {
    expect(await statusAfterExpiry({ minutesPastDeadline: 31, paused: true })).toBe("ACTIVE");
  });

  it("still fails a paused session that was never picked up again", async () => {
    expect(await statusAfterExpiry({ minutesPastDeadline: 46, paused: true })).toBe("FAILED");
  });
});
