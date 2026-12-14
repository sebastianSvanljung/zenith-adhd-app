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

// Shown until the App Store gives the price in the person's own currency.
const PLAN_PRICES = { PRO: "€4.99", ELITE: "€9.99" };

module.exports = { PLAN_LIMITS, PLAN_PRICES };
