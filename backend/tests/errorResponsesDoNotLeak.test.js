const fs = require("fs");
const path = require("path");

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
const { captureException } = require("../analytics.js");
const templatesRouter = require("../routes/taskTemplates.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const ROUTES_DIRECTORY = path.join(__dirname, "..", "routes");

// A thrown error's own text can carry the database's wording: a column or constraint
// name, a hostname and port during an outage, or "password authentication failed for
// user ...". It is for our logs, not for whoever called the API. Every route reports
// the real error through captureException and answers with a fixed code instead.
describe("no route sends a thrown error's text to the caller", () => {
  const routeFiles = fs.readdirSync(ROUTES_DIRECTORY).filter(file => file.endsWith(".js"));

  // A res.json(...) or res.send(...) statement that reads .message or .stack off a
  // variable named like an error (err, error, caughtError, databaseError ...).
  const ERROR_TEXT_IN_A_RESPONSE = /res\.(?:status\(\d+\)\.)?(?:json|send)\([^;]*\b\w*(?:err|Err)\w*\.(?:message|stack)\b/;

  it("scans the route files, so this test cannot pass by finding nothing to look at", () => {
    expect(routeFiles.length).toBeGreaterThan(10);
  });

  it.each(routeFiles)("%s answers errors with a fixed code, never with error text", (file) => {
    const source = fs.readFileSync(path.join(ROUTES_DIRECTORY, file), "utf8");

    const leak = source.match(ERROR_TEXT_IN_A_RESPONSE);

    expect(leak && leak[0]).toBeNull();
  });
});

describe("a database failure in a real route", () => {
  let server;
  beforeAll(async () => { server = await startRouteServer(templatesRouter); });
  afterAll(async () => { await server.close(); });
  beforeEach(() => {
    pool.query.mockReset();
    captureException.mockClear();
    jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { jest.restoreAllMocks(); });

  it("is answered with a fixed code, and none of the database's own words reach the caller", async () => {
    pool.query.mockRejectedValue(new Error('password authentication failed for user "app_user" at 10.0.0.5:5432'));

    const response = await fetch(`${server.baseUrl}/api/task-templates`);
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(JSON.parse(text)).toEqual({ error: "INTERNAL_ERROR" });
    expect(text).not.toMatch(/password|authentication|app_user|10\.0\.0\.5|5432/);
  });

  it("still reports the real error to the error tracker, so nothing is lost", async () => {
    const failure = new Error("connection refused");
    pool.query.mockRejectedValue(failure);

    await fetch(`${server.baseUrl}/api/task-templates`);

    expect(captureException).toHaveBeenCalledWith(failure, "user_test", { context: "route_task_templates_list" });
  });
});
