jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../analytics.js", () => ({
  track: jest.fn(),
  captureException: jest.fn(),
  identify: jest.fn(),
}));
jest.mock("../lib/clients.js", () => ({ clerkClient: { users: { getUser: jest.fn() } } }));
jest.mock("../lib/realtime.js", () => ({ pushUserPatch: jest.fn().mockResolvedValue(undefined) }));

const pool = require("../lib/db.js");
const { track } = require("../analytics.js");
const { clerkClient } = require("../lib/clients.js");
const { xpRequiredForLevel } = require("../lib/economy.js");
const router = require("../routes/users.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const NEW_USER_ID = 42;

let server;
let client;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  track.mockClear();
  client = { query: jest.fn(), release: jest.fn() };
  pool.connect.mockReset();
  pool.connect.mockResolvedValue(client);
  clerkClient.users.getUser.mockReset();
  clerkClient.users.getUser.mockResolvedValue({
    username: "tamiro_tester",
    primaryEmailAddressId: "email_1",
    emailAddresses: [{ id: "email_1", emailAddress: "tester@example.com" }],
  });

  client.query.mockImplementation(async (sql) => {
    if (sql.includes("INSERT INTO users")) return { rows: [{ id: NEW_USER_ID }] };
    return { rows: [] }; // BEGIN, the skills insert, the mastery read, COMMIT
  });
});

function createAccount() {
  return fetch(`${server.baseUrl}/user`, { method: "POST" });
}

function theSkillSeedingQuery() {
  return client.query.mock.calls.find(([sql]) => sql.includes("INSERT INTO user_skills"));
}

// A brand-new skill is stored as needing the level 1 price for its next level,
// the same figure session completion levels it up with. It was a hard-coded 500,
// which made every untouched skill's bar look five times emptier than it was.
describe("POST /user — the skills a new account starts with", () => {
  it("creates the account", async () => {
    const res = await createAccount();

    expect(res.status).toBe(201);
    expect((await res.json()).id).toBe(NEW_USER_ID);
  });

  it("seeds every skill at level 1 with the level 1 price from the shared XP curve", async () => {
    await createAccount();

    const [, parameters] = theSkillSeedingQuery();
    expect(parameters).toEqual([NEW_USER_ID, xpRequiredForLevel(1)]);
    expect(xpRequiredForLevel(1)).toBe(100);
  });

  it("no longer hard-codes a price into the query text", async () => {
    await createAccount();

    const [sql] = theSkillSeedingQuery();
    expect(sql).not.toMatch(/\b500\b/);
  });

  it("rolls the whole sign-up back if seeding the skills fails, leaving no half-made account", async () => {
    client.query.mockImplementation(async (sql) => {
      if (sql.includes("INSERT INTO users")) return { rows: [{ id: NEW_USER_ID }] };
      if (sql.includes("INSERT INTO user_skills")) throw new Error("database failure");
      return { rows: [] };
    });

    const res = await createAccount();

    expect(res.status).toBe(500);
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.query).not.toHaveBeenCalledWith("COMMIT");
  });
});

describe("POST /user — the account_created analytics event", () => {
  it("records the new account once, with the account ID and no other properties", async () => {
    await createAccount();

    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("user_test", "account_created");
  });

  it("records it only after the account is committed", async () => {
    await createAccount();

    const commitOrder = client.query.mock.invocationCallOrder[
      client.query.mock.calls.findIndex(([sql]) => sql === "COMMIT")
    ];
    const trackOrder = track.mock.invocationCallOrder[0];
    expect(trackOrder).toBeGreaterThan(commitOrder);
  });

  it("records nothing when the sign-up is rolled back", async () => {
    client.query.mockImplementation(async (sql) => {
      if (sql.includes("INSERT INTO users")) return { rows: [{ id: NEW_USER_ID }] };
      if (sql.includes("INSERT INTO user_skills")) throw new Error("database failure");
      return { rows: [] };
    });

    await createAccount();

    expect(track).not.toHaveBeenCalled();
  });
});
