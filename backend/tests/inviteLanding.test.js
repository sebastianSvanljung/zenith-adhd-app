jest.mock("../lib/db.js", () => ({ query: jest.fn() }));

const pool = require("../lib/db.js");
const router = require("../routes/social.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

let server;
beforeAll(async () => { server = await startRouteServer(router); });
afterAll(async () => { await server.close(); });
beforeEach(() => { pool.query.mockReset(); });

function get(path) {
  return fetch(server.baseUrl + path);
}

describe("GET /api/invite/:code (public acquisition landing page)", () => {
  it("returns the inviter's username and counts the click for a real code", async () => {
    pool.query.mockImplementation(async (sql) => {
      if (sql.includes("invite_link_clicks = invite_link_clicks + 1")) {
        return { rows: [{ username: "sam" }] };
      }
      throw new Error(`Unexpected query in test: ${sql}`);
    });

    const response = await get("/api/invite/ABC123");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ valid: true, inviterUsername: "sam" });
  });

  it("uppercases the code before matching, same as redeem-invite", async () => {
    pool.query.mockImplementation(async (sql, params) => {
      expect(params[0]).toBe("ABC123");
      return { rows: [{ username: "sam" }] };
    });

    await get("/api/invite/abc123");
  });

  it("404s with CODE_NOT_FOUND for a code nobody has, and still only ran one query", async () => {
    pool.query.mockImplementation(async () => ({ rows: [] }));

    const response = await get("/api/invite/ZZZZZZ");

    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("CODE_NOT_FOUND");
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  it("requires no auth at all — this is the whole point of the route", async () => {
    pool.query.mockImplementation(async () => ({ rows: [{ username: "sam" }] }));

    // No Authorization header anywhere in this test file, unlike every other
    // social.js test — a 401 here would mean requireAuth leaked onto this route.
    const response = await get("/api/invite/ABC123");

    expect(response.status).not.toBe(401);
  });
});
