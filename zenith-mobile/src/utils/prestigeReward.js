// The credits every prestige pays. The server decides the amount (routes/subscription.js
// pays the Mythic loot value); this copy exists so the confirmation sheet can say it
// before the server answers. A test in backend/tests/prestigeReward.test.js fails if the
// two ever differ. Plain CommonJS so the backend's Jest can load it.
const PRESTIGE_CREDIT_REWARD = 3500;

module.exports = { PRESTIGE_CREDIT_REWARD };
