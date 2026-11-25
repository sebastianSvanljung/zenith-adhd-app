// What the paid plans include, for every screen that describes them. The numbers are what the
// server enforces (backend/lib/economy.js); backend/tests/planPerks.test.js fails if they drift.
// CommonJS, so that test can read it.

const PLAN_LIMITS = {
  pauseMinutes: { FREE: 3, PRO: 8, ELITE: 15 },
  templates:    { FREE: 1, PRO: 5, ELITE: Infinity },
};

// The one-line summaries under each plan in Settings.
const PLAN_SUMMARY = {
  PRO:   `6 months of history · CSV export · ${PLAN_LIMITS.pauseMinutes.PRO} min pause allowance · ${PLAN_LIMITS.templates.PRO} task templates · Insights`,
  ELITE: `History with no date limit · CSV export · ${PLAN_LIMITS.pauseMinutes.ELITE} min pause allowance · Unlimited task templates · Instant shield replenish · Deeper Insights`,
};

module.exports = { PLAN_LIMITS, PLAN_SUMMARY };
