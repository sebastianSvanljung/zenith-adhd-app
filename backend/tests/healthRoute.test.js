jest.mock("../lib/db.js", () => ({ query: jest.fn() }));

const pool = require("../lib/db.js");
const router = require("../routes/health.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => { pool.query.mockReset(); });

describe("GET /health", () => {
  it("answers ok when the database answers, without asking anyone to sign in", async () => {
    pool.query.mockResolvedValue({ rows: [] });

    const response = await fetch(`${server.baseUrl}/health`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("answers 503 when the database does not, without repeating the database's message", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    pool.query.mockRejectedValue(new Error("password authentication failed for user postgres"));

    const response = await fetch(`${server.baseUrl}/health`);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "database_unreachable" });
  });
});
