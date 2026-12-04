const { registerStreakReaper } = require("./streakReaper.js");
const { registerSessionExpiry } = require("./sessionExpiry.js");
const { registerStreakAtRisk } = require("./streakAtRisk.js");
const { registerWeeklySummary } = require("./weeklySummary.js");
const { registerReengagementPush } = require("./reengagementPush.js");


function registerCronJobs() {
  registerStreakReaper();
  registerSessionExpiry();
  registerStreakAtRisk();
  registerWeeklySummary();
  registerReengagementPush();

}

module.exports = { registerCronJobs };
