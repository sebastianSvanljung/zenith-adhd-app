jest.mock("../../lib/db.js", () => require("./support/testPool.js"));
jest.mock("../../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_recap" };
    next();
  },
}));
jest.mock("../../analytics.js", () => ({ track: jest.fn(), identify: jest.fn(), captureException: jest.fn() }));

const pool = require("./support/testPool.js");
const { rebuildDatabase } = require("./support/rebuildDatabase.js");
const { startRouteServer } = require("../helpers/startRouteServer.js");

let server;
let userId;

beforeAll(async () => {
  await rebuildDatabase();
  server = await startRouteServer(require("../../routes/stats.js"));
});

afterAll(async () => {
  await server.close();
  await pool.end();
});

beforeEach(async () => {
  await pool.query("TRUNCATE users, tasks CASCADE");
  const person = await pool.query("INSERT INTO users (external_id) VALUES ('user_recap') RETURNING id");
  userId = person.rows[0].id;
});

async function addFinishedSession(skillName, minutes) {
  await pool.query(
    `INSERT INTO tasks (user_id, title, duration_minutes, stake_amount, status, skill_id, completed_at)
     VALUES ($1, 'Write the report', $2, 100, 'SUCCESS', (SELECT id FROM skills WHERE name = $3), NOW() - INTERVAL '1 hour')`,
    [String(userId), minutes, skillName],
  );
}

async function weeklyRecap() {
  const response = await fetch(`${server.baseUrl}/api/stats/weekly-recap`);
  return { status: response.status, body: await response.json() };
}

describe("the weekly recap in a real database", () => {
  it("adds up the week and names the skill trained most", async () => {
    await addFinishedSession("Vitality", 25);
    await addFinishedSession("Vitality", 25);
    await addFinishedSession("Learning", 30);

    const recap = await weeklyRecap();

    expect(recap.status).toBe(200);
    expect(recap.body.thisWeek).toEqual({ session_count: 3, total_minutes: 80, top_skill: "Vitality" });
  });

  it("counts sessions that have no skill", async () => {
    await addFinishedSession(null, 50);

    const recap = await weeklyRecap();

    expect(recap.status).toBe(200);
    expect(recap.body.thisWeek).toEqual({ session_count: 1, total_minutes: 50, top_skill: null });
  });

  it("gives zeros for a week with no sessions", async () => {
    const recap = await weeklyRecap();

    expect(recap.status).toBe(200);
    expect(recap.body.thisWeek).toEqual({ session_count: 0, total_minutes: 0, top_skill: null });
  });
});
