const { registerStreakReaper } = require("./streakReaper.js");
const { registerSessionExpiry } = require("./sessionExpiry.js");
const { registerStreakAtRisk } = require("./streakAtRisk.js");
const { registerWeeklySummary } = require("./weeklySummary.js");
const { registerReengagementPush } = require("./reengagementPush.js");
const { registerFocusTogetherReminders } = require("./focusTogetherReminders.js");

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
  // registerLeaderboardReward() is paused, not deleted — the leaderboard menu
  // entry is hidden (see MoreScreen.js) since it ranks you against friends and
  // the real user count is too small for that to mean anything right now. The
  // cron would otherwise auto-award and celebrate a "win" every week for
  // anyone with no friends, since its own query counts a friendless user as a
  // one-person circle — confusing for a feature nobody can even navigate to.
  // Re-enable alongside the menu row once there's an actual reason to.
  registerFocusTogetherReminders();
}

module.exports = { registerCronJobs };
