jest.mock("node-cron", () => ({ schedule: jest.fn() }));
jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../lib/push.js", () => ({ sendExpoPushToUser: jest.fn().mockResolvedValue(undefined) }));
jest.mock("../analytics.js", () => ({ captureException: jest.fn() }));

const cron = require("node-cron");
const pool = require("../lib/db.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { registerWeeklySummary } = require("../cron/weeklySummary.js");

let runTick;
beforeEach(() => {
  pool.query.mockReset();
  sendExpoPushToUser.mockClear();
  cron.schedule.mockClear();
  registerWeeklySummary();
  runTick = cron.schedule.mock.calls[0][1];
});

describe("Weekly summary cron", () => {
  it("runs hourly, so it can catch each user's own Sunday 6pm", () => {
    expect(cron.schedule.mock.calls[0][0]).toBe("0 * * * *");
  });

  it("sends nothing when nobody's week-boundary hour matches", async () => {
    pool.query.mockResolvedValue({ rows: [] });

    await runTick();

    expect(sendExpoPushToUser).not.toHaveBeenCalled();
  });
});
