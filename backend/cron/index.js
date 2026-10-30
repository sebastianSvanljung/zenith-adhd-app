const { registerStreakReaper } = require("./streakReaper.js");
const { registerSessionExpiry } = require("./sessionExpiry.js");
const { registerStreakAtRisk } = require("./streakAtRisk.js");
const { registerWeeklySummary } = require("./weeklySummary.js");
const { registerReengagementPush } = require("./reengagementPush.js");

// Called once from server.js, guarded by require.main === module there —
// each register*() call just schedules its cron job, it doesn't check the
// guard itself (that check only means anything relative to the actual entry
// script, i.e. server.js, not whichever file it's literally written in).
function registerCronJobs() {
  registerStreakReaper();
  registerSessionExpiry();
  registerStreakAtRisk();
  registerWeeklySummary();
  registerReengagementPush();
  // registerLeaderboardReward() and registerFocusTogetherReminders() are both
  // paused, not deleted — Focus Together and the leaderboard are hidden from
  // the app entirely (see MoreScreen.js) since the real user count is too
  // small for either to mean anything right now. Checked before disabling the
  // reminders cron specifically: zero sessions were PENDING/ACCEPTED with a
  // future scheduled_at at the time this was turned off, so nobody's reminder
  // or start-time ping was silently dropped. Re-enable both alongside the menu
  // rows once there's an actual reason to.
}

module.exports = { registerCronJobs };
