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
  deletePerson: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../lib/clients.js", () => ({ clerkClient: { users: { deleteUser: jest.fn() } } }));
jest.mock("../lib/realtime.js", () => ({ pushUserPatch: jest.fn().mockResolvedValue(undefined) }));

const pool = require("../lib/db.js");
const { clerkClient } = require("../lib/clients.js");
const { deletePerson } = require("../analytics.js");
const router = require("../routes/users.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const ACCOUNT_ID = 7;

const TABLES_THAT_HOLD_PERSONAL_DATA = [
  "inventory",
  "user_skills",
  "tasks",
  "daily_stats",
  "push_subscriptions",
  "user_achievements",
  "task_templates",
  "focus_time_milestones",
  "skill_level_milestones",
  "streak_milestones",
];

let server;
let client;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  client = { query: jest.fn(), release: jest.fn() };
  pool.connect.mockReset();
  pool.connect.mockResolvedValue(client);
  clerkClient.users.deleteUser.mockReset();
  clerkClient.users.deleteUser.mockResolvedValue({});
  deletePerson.mockClear();
});

function fakeDatabase({ hasAccount = true, legacyTable = null, failOn = null, failCommit = false } = {}) {
  client.query.mockImplementation(async (sql) => {
    if (failOn && sql.includes(failOn)) throw new Error("database failure");
    if (sql === "COMMIT" && failCommit) throw new Error("commit failure");
    if (sql.includes("SELECT id FROM users")) return { rows: hasAccount ? [{ id: ACCOUNT_ID }] : [] };
    if (sql.includes("to_regclass")) return { rows: [{ legacy_table: legacyTable }] };
    return { rows: [] };
  });
}

function deleteAccount() {
  return fetch(`${server.baseUrl}/user/account`, { method: "DELETE" });
}

function statementsRun() {
  return client.query.mock.calls.map((call) => call[0]);
}

function callOrderOfStatement(matches) {
  const index = client.query.mock.calls.findIndex((call) => matches(call[0]));
  return index === -1 ? null : client.query.mock.invocationCallOrder[index];
}

function clerkCallOrder() {
  return clerkClient.users.deleteUser.mock.invocationCallOrder[0] ?? null;
}

describe("DELETE /user/account", () => {
  it("deletes every table that holds the person's data, then the account, then the login, and commits last", async () => {
    fakeDatabase();

    const response = await deleteAccount();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    TABLES_THAT_HOLD_PERSONAL_DATA.forEach((table) => {
      expect(statementsRun().some((sql) => sql.startsWith(`DELETE FROM ${table} `))).toBe(true);
    });
    const accountDeletedAt = callOrderOfStatement((sql) => sql.startsWith("DELETE FROM users "));
    const committedAt = callOrderOfStatement((sql) => sql === "COMMIT");
    expect(accountDeletedAt).toBeLessThan(clerkCallOrder());
    expect(clerkCallOrder()).toBeLessThan(committedAt);
    expect(clerkClient.users.deleteUser).toHaveBeenCalledWith("user_test");
  });

  it("never touches the Clerk login when a database delete fails, so the person can retry", async () => {
    fakeDatabase({ failOn: "DELETE FROM tasks " });

    const response = await deleteAccount();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "DELETE_FAILED" });
    expect(clerkClient.users.deleteUser).not.toHaveBeenCalled();
    expect(statementsRun()).toContain("ROLLBACK");
    expect(statementsRun()).not.toContain("COMMIT");
  });

  it("rolls everything back when Clerk refuses, leaving the account fully intact", async () => {
    fakeDatabase();
    clerkClient.users.deleteUser.mockRejectedValue(Object.assign(new Error("clerk is down"), { status: 500 }));

    const response = await deleteAccount();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "DELETE_FAILED" });
    expect(statementsRun()).toContain("ROLLBACK");
    expect(statementsRun()).not.toContain("COMMIT");
  });

  it("treats a login that Clerk no longer has as already removed and finishes the cleanup", async () => {
    fakeDatabase();
    clerkClient.users.deleteUser.mockRejectedValue(Object.assign(new Error("not found"), { status: 404 }));

    const response = await deleteAccount();

    expect(response.status).toBe(200);
    expect(statementsRun()).toContain("COMMIT");
  });

  it("removes the login of someone who signed up on the website and never got a profile row", async () => {
    fakeDatabase({ hasAccount: false });

    const response = await deleteAccount();

    expect(response.status).toBe(200);
    expect(statementsRun().some((sql) => sql.startsWith("DELETE FROM"))).toBe(false);
    expect(clerkClient.users.deleteUser).toHaveBeenCalledWith("user_test");
    expect(statementsRun()).toContain("COMMIT");
  });

  it("reports an incomplete deletion when the commit fails after the login is already gone", async () => {
    fakeDatabase({ failCommit: true });

    const response = await deleteAccount();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "DELETE_INCOMPLETE" });
    expect(clerkClient.users.deleteUser).toHaveBeenCalled();
  });

  it("clears the legacy system_modules rows, before the account row, only when that table exists", async () => {
    fakeDatabase({ legacyTable: "system_modules" });

    await deleteAccount();

    const legacyDeletedAt = callOrderOfStatement((sql) => sql.startsWith("DELETE FROM system_modules"));
    const accountDeletedAt = callOrderOfStatement((sql) => sql.startsWith("DELETE FROM users "));
    expect(legacyDeletedAt).not.toBeNull();
    expect(legacyDeletedAt).toBeLessThan(accountDeletedAt);
  });

  it("does not query the legacy system_modules table when it is gone", async () => {
    fakeDatabase({ legacyTable: null });

    const response = await deleteAccount();

    expect(response.status).toBe(200);
    expect(statementsRun().some((sql) => sql.startsWith("DELETE FROM system_modules"))).toBe(false);
  });
});

describe("DELETE /user/account — the person's analytics", () => {
  it("asks for them to be deleted, once the account is gone", async () => {
    fakeDatabase();

    const response = await deleteAccount();

    expect(response.status).toBe(200);
    expect(deletePerson).toHaveBeenCalledTimes(1);
    expect(deletePerson).toHaveBeenCalledWith("user_test");
    expect(deletePerson.mock.invocationCallOrder[0]).toBeGreaterThan(callOrderOfStatement((sql) => sql === "COMMIT"));
  });

  it("keeps them when the account could not be deleted", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    fakeDatabase({ failOn: "DELETE FROM tasks" });

    await deleteAccount();

    expect(deletePerson).not.toHaveBeenCalled();
  });

  it("keeps them when the deletion could not be saved", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    fakeDatabase({ failCommit: true });

    await deleteAccount();

    expect(deletePerson).not.toHaveBeenCalled();
  });
});
