// What the paid plans include, for every screen that describes them. The numbers are what the
// server enforces (backend/lib/economy.js); backend/tests/planPerks.test.js fails if they drift.
// CommonJS, so that test can read it.

const PLAN_LIMITS = {
  pauseMinutes: { FREE: 3, PRO: 8, ELITE: 15 },
  templates:    { FREE: 1, PRO: 5, ELITE: Infinity },
  historyDays:  { FREE: 7, PRO: 90, ELITE: 365 },
  insightsDays: { PRO: 30, ELITE: 90 },
  // The most sessions one History request can ask for.
  historyRows:  5000,
};

// The one-line summaries under each plan in Settings.
const PLAN_SUMMARY = {
  PRO:   `${PLAN_LIMITS.historyDays.PRO} days of history · CSV export · ${PLAN_LIMITS.pauseMinutes.PRO} min pause allowance · ${PLAN_LIMITS.templates.PRO} task templates · Insights, last ${PLAN_LIMITS.insightsDays.PRO} days`,
  ELITE: `1 year of history · CSV export · ${PLAN_LIMITS.pauseMinutes.ELITE} min pause allowance · Unlimited task templates · Instant shield replenish · Deeper Insights, last ${PLAN_LIMITS.insightsDays.ELITE} days`,
};

module.exports = { PLAN_LIMITS, PLAN_SUMMARY };
