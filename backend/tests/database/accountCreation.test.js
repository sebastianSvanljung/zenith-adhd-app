jest.mock("../../lib/db.js", () => require("./support/testPool.js"));
jest.mock("../../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_new" };
    next();
  },
}));
jest.mock("../../lib/clients.js", () => ({
  clerkClient: {
    users: {
      getUser: jest.fn().mockResolvedValue({
        username: "new_person",
        primaryEmailAddressId: "email_1",
        emailAddresses: [{ id: "email_1", emailAddress: "new@example.com" }],
      }),
    },
  },
}));
jest.mock("../../lib/realtime.js", () => ({ pushUserPatch: jest.fn().mockResolvedValue(undefined) }));
jest.mock("../../analytics.js", () => ({ track: jest.fn(), identify: jest.fn(), captureException: jest.fn() }));

const pool = require("./support/testPool.js");
const { track } = require("../../analytics.js");
const { rebuildDatabase, SKILL_NAMES } = require("./support/rebuildDatabase.js");
const { startRouteServer } = require("../helpers/startRouteServer.js");

let server;

beforeAll(async () => {
  await rebuildDatabase();
  server = await startRouteServer(require("../../routes/users.js"));
});

afterAll(async () => {
  await server.close();
  await pool.end();
});

function post(route) {
  return fetch(`${server.baseUrl}${route}`, { method: "POST" });
}

async function countOf(table) {
  const result = await pool.query(`SELECT COUNT(*)::int AS total FROM ${table}`);
  return result.rows[0].total;
}

describe("creating an account in a real database", () => {
  it("saves the person with every skill at level 1", async () => {
    const response = await post("/user");

    expect(response.status).toBe(201);
    expect(await countOf("users")).toBe(1);
    const skills = await pool.query("SELECT level, xp, next_level_xp FROM user_skills");
    expect(skills.rows).toHaveLength(SKILL_NAMES.length);
    expect(skills.rows.every((skill) => skill.level === 1 && skill.xp === 0)).toBe(true);
  });

  it("refuses a second account for the same sign-in and leaves nothing half-made", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await post("/user");

    expect(response.status).toBe(500);
    expect(await countOf("users")).toBe(1);
    expect(await countOf("user_skills")).toBe(SKILL_NAMES.length);
  });

  it("records finished onboarding once, however often the app reports it", async () => {
    track.mockClear();

    const first = await post("/api/onboarding/complete");
    const second = await post("/api/onboarding/complete");

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(track.mock.calls).toEqual([["user_new", "onboarding_completed"]]);
    const person = await pool.query("SELECT has_seen_onboarding FROM users");
    expect(person.rows[0].has_seen_onboarding).toBe(true);
  });
});
