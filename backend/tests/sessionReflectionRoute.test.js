jest.mock("../lib/db.js", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../lib/auth.js", () => ({
  requireAuth: (req, res, next) => {
    req.auth = { userId: "user_test" };
    next();
  },
}));
jest.mock("../lib/realtime.js", () => ({
  pushUserPatch: jest.fn().mockResolvedValue(undefined),
  presenceMap: new Map(),
  broadcastPresence: jest.fn(),
  setPresencePaused: jest.fn(),
}));
jest.mock("../analytics.js", () => ({
  track: jest.fn(),
  captureException: jest.fn(),
  identify: jest.fn(),
}));
jest.mock("../achievementService.js", () => ({ evaluateAchievements: jest.fn().mockResolvedValue([]) }));

const pool = require("../lib/db.js");
const { track, captureException } = require("../analytics.js");
const tasksRouter = require("../routes/tasks.js");
const statsRouter = require("../routes/stats.js");
const { startRouteServer } = require("./helpers/startRouteServer.js");

const TASK_ID = "42";

let tasksServer;
let statsServer;
beforeAll(async () => {
  tasksServer = await startRouteServer(tasksRouter);
  statsServer = await startRouteServer(statsRouter);
});
afterAll(async () => {
  await tasksServer.close();
  await statsServer.close();
});

beforeEach(() => {
  pool.query.mockReset();
  pool.query.mockResolvedValue({ rowCount: 1, rows: [{ id: TASK_ID }] });
  track.mockReset();
  captureException.mockReset();
});

function saveReflection(body) {
  return fetch(`${tasksServer.baseUrl}/api/tasks/${TASK_ID}/reflection`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// The parameters the UPDATE was run with, in the order the route passes them:
// task id, the caller's external id, then a "was it sent" flag and value for the
// rating, then the same pair for the note.
function updateParams() {
  const [, params] = pool.query.mock.calls[0];
  return params;
}

describe("PATCH /api/tasks/:id/reflection — what gets saved", () => {
  it("saves a rating on its own and leaves the note alone", async () => {
    const response = await saveReflection({ rating: 2 });

    expect(response.status).toBe(200);
    expect(updateParams()).toEqual([TASK_ID, "user_test", true, 2, false, null]);
  });

  it("saves a note on its own, trimmed, and leaves the rating alone", async () => {
    const response = await saveReflection({ note: "  slept badly  " });

    expect(response.status).toBe(200);
    expect(updateParams()).toEqual([TASK_ID, "user_test", false, null, true, "slept badly"]);
  });

  it.each([
    ["an empty string", ""],
    ["only spaces", "   "],
    ["null", null],
  ])("treats %s as the user clearing the note", async (name, note) => {
    const response = await saveReflection({ note });

    expect(response.status).toBe(200);
    expect(updateParams()).toEqual([TASK_ID, "user_test", false, null, true, null]);
  });

  it("saves both together when both are sent", async () => {
    await saveReflection({ rating: 1, note: "good one" });

    expect(updateParams()).toEqual([TASK_ID, "user_test", true, 1, true, "good one"]);
  });

  it("only updates finished sessions that belong to the caller", async () => {
    await saveReflection({ rating: 3 });

    const [sql] = pool.query.mock.calls[0];
    expect(sql).toContain("users.external_id::text = $2");
    expect(sql).toContain("tasks.status = 'SUCCESS'");
  });
});

describe("PATCH /api/tasks/:id/reflection — what is refused", () => {
  it.each([
    ["zero", 0],
    ["above the range", 4],
    ["a string", "2"],
    ["a decimal", 2.5],
    ["null", null],
    ["a boolean", true],
  ])("rejects a rating that is %s", async (name, rating) => {
    const response = await saveReflection({ rating });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("INVALID_RATING");
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects a note that is not text", async () => {
    const response = await saveReflection({ note: 5 });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("INVALID_NOTE");
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects a note over 280 characters but accepts exactly 280", async () => {
    const tooLong = await saveReflection({ note: "a".repeat(281) });
    expect(tooLong.status).toBe(400);
    expect((await tooLong.json()).error).toBe("NOTE_TOO_LONG");
    expect(pool.query).not.toHaveBeenCalled();

    const exactlyAtLimit = await saveReflection({ note: "a".repeat(280) });
    expect(exactlyAtLimit.status).toBe(200);
  });

  it("rejects a request with neither a rating nor a note", async () => {
    const response = await saveReflection({});

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("NOTHING_TO_SAVE");
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("answers 404 when no row matched, without sending any analytics", async () => {
    pool.query.mockResolvedValue({ rowCount: 0, rows: [] });

    const response = await saveReflection({ rating: 2 });

    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("TASK_NOT_FOUND");
    expect(track).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/tasks/:id/reflection — analytics and failures", () => {
  it("sends only the rating number to analytics", async () => {
    await saveReflection({ rating: 3, note: "private words" });

    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("user_test", "session_reflected", { rating: 3 });
  });

  it("sends nothing to analytics when only a note was saved", async () => {
    await saveReflection({ note: "private words" });

    expect(track).not.toHaveBeenCalled();
  });

  it("reports a database failure without leaking the error text to the client", async () => {
    const failure = new Error("connection refused");
    pool.query.mockRejectedValue(failure);

    const response = await saveReflection({ rating: 2 });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "REFLECTION_SAVE_FAILED" });
    expect(captureException).toHaveBeenCalledWith(failure, "user_test", { route: "task_reflection" });
  });
});

describe("GET /api/stats/summit-history — reflection fields", () => {
  it("selects and returns the rating and note for each session", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ account_tier: 0 }] })
      .mockResolvedValueOnce({ rows: [{ id: 1, title: "Write report", reflection_rating: 2, reflection_note: "ok" }] });

    const response = await fetch(`${statsServer.baseUrl}/api/stats/summit-history`);
    const sessions = await response.json();

    expect(response.status).toBe(200);
    expect(sessions[0].reflection_rating).toBe(2);
    expect(sessions[0].reflection_note).toBe("ok");

    const [historySql] = pool.query.mock.calls[1];
    expect(historySql).toContain("tasks.reflection_rating");
    expect(historySql).toContain("tasks.reflection_note");
  });
});
