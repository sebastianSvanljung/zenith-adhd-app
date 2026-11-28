const {
  TIER_MAX_PAUSE_SECONDS, TIER_MAX_TEMPLATES, TIER_HISTORY_DAYS, TIER_INSIGHTS_DAYS, PATTERN_DAYS, HISTORY_ROW_LIMIT,
} = require("../lib/economy.js");
const { PLAN_LIMITS } = require("../../zenith-mobile/src/constants/plans.js");

const TIER_OF = { FREE: 0, PRO: 1, ELITE: 2 };

describe("the plan limits the app advertises", () => {
  it.each(Object.keys(TIER_OF))("matches the pause the server allows on %s", (plan) => {
    expect(PLAN_LIMITS.pauseMinutes[plan] * 60).toBe(TIER_MAX_PAUSE_SECONDS[TIER_OF[plan]]);
  });

  it.each(Object.keys(TIER_OF))("matches the number of task templates the server allows on %s", (plan) => {
    expect(PLAN_LIMITS.templates[plan]).toBe(TIER_MAX_TEMPLATES[TIER_OF[plan]]);
  });

  it.each(Object.keys(TIER_OF))("matches how far back History goes on %s", (plan) => {
    expect(PLAN_LIMITS.historyDays[plan]).toBe(TIER_HISTORY_DAYS[TIER_OF[plan]]);
  });

  it.each(["PRO", "ELITE"])("matches how far back Insights goes on %s", (plan) => {
    expect(PLAN_LIMITS.insightsDays[plan]).toBe(TIER_INSIGHTS_DAYS[TIER_OF[plan]]);
  });

  it("asks History for no more sessions than the server sends", () => {
    expect(PLAN_LIMITS.historyRows).toBe(HISTORY_ROW_LIMIT);
  });

  it("gives every paid tier at least as long for patterns as ELITE's Insights", () => {
    expect(PATTERN_DAYS).toBeGreaterThanOrEqual(TIER_INSIGHTS_DAYS[2]);
  });
});
