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

const pool = require("../lib/db.js");
const router = require("../routes/taskTemplates.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const SELF_ID = 7;

let server;
let client;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => {
  client = { query: jest.fn(), release: jest.fn() };
  pool.connect.mockReset();
  pool.connect.mockResolvedValue(client);
});

// Answers each query on the transaction client by matching a fragment of its
// SQL. A test only needs to override the tier/role and the existing count.
function fakeDatabase({ tier = 0, role = "FREE", existingCount = 0 } = {}) {
  const responses = {
    "COALESCE(account_tier": [{ id: SELF_ID, account_tier: tier, role }],
    "SELECT COUNT(*) FROM task_templates": [{ count: String(existingCount) }],
    "FROM skills": [{ id: 3, name: "Resolve" }],
    "INSERT INTO task_templates": [{ id: 500, task_name: "Write report", duration_minutes: 30 }],
  };
  client.query.mockImplementation(async (sql) => {
    for (const [fragment, rows] of Object.entries(responses)) {
      if (sql.includes(fragment)) return { rows };
    }
    return { rows: [] }; // BEGIN, COMMIT, ROLLBACK
  });
}

function saveTemplate(extra = {}) {
  return fetch(`${server.baseUrl}/api/task-templates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ taskName: "Write report", durationMinutes: 30, ...extra }),
  });
}

describe("POST /api/task-templates — tier limits", () => {
  it("lets a FREE user save their first template", async () => {
    fakeDatabase({ tier: 0, existingCount: 0 });

    const response = await saveTemplate();

    expect(response.status).toBe(201);
  });

  it("blocks a FREE user's second template and points them at PRO", async () => {
    fakeDatabase({ tier: 0, existingCount: 1 });

    const response = await saveTemplate();
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toMatchObject({ error: "TEMPLATE_LIMIT_REACHED" });
    expect(body.message).toMatch(/upgrade to pro/i);
  });

  it("lets a PRO user save up to their limit", async () => {
    fakeDatabase({ tier: 1, role: "PRO", existingCount: 4 });

    const response = await saveTemplate();

    expect(response.status).toBe(201);
  });

  it("blocks a PRO user past their limit and points them at ELITE", async () => {
    fakeDatabase({ tier: 1, role: "PRO", existingCount: 5 });

    const response = await saveTemplate();
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.message).toMatch(/upgrade to elite/i);
  });

  it("never limits an ELITE user", async () => {
    fakeDatabase({ tier: 2, role: "ELITE", existingCount: 500 });

    const response = await saveTemplate();

    expect(response.status).toBe(201);
  });

  it("never limits an ADMIN regardless of stored tier", async () => {
    fakeDatabase({ tier: 0, role: "ADMIN", existingCount: 500 });

    const response = await saveTemplate();

    expect(response.status).toBe(201);
  });
});
