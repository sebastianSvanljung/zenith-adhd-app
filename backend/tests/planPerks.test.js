const { TIER_MAX_PAUSE_SECONDS, TIER_MAX_TEMPLATES } = require("../lib/economy.js");
const { PLAN_LIMITS } = require("../../zenith-mobile/src/constants/plans.js");

const TIER_OF = { FREE: 0, PRO: 1, ELITE: 2 };

describe("the plan limits the app advertises", () => {
  it.each(Object.keys(TIER_OF))("matches the pause the server allows on %s", (plan) => {
    expect(PLAN_LIMITS.pauseMinutes[plan] * 60).toBe(TIER_MAX_PAUSE_SECONDS[TIER_OF[plan]]);
  });

  it.each(Object.keys(TIER_OF))("matches the number of task templates the server allows on %s", (plan) => {
    expect(PLAN_LIMITS.templates[plan]).toBe(TIER_MAX_TEMPLATES[TIER_OF[plan]]);
  });
});
