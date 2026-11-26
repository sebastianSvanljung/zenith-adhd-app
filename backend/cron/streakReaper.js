const cron = require("node-cron");
const pool = require("../lib/db.js");
const { pushUserPatch } = require("../lib/realtime.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { captureException } = require("../analytics.js");

function registerStreakReaper() {
cron.schedule("0 * * * *", async () => {
  try {
    // A "missed day" is defined by the user's own local calendar date, not a
    // rolling 24-hour window — matching the streak-increment logic in
    // routes/tasks.js exactly. A gap of 2+ local calendar days between
    // streak_last_updated and now means at least one full day passed with no
    // completion (day N -> day N+1 is still "today" for them; day N+2 means
    // day N+1 came and went with nothing logged).
    const expired = await pool.query(
      `SELECT id, external_id, username, streak, streak_shield, streak_in_grace, COALESCE(role, 'FREE') AS role
       FROM users
       WHERE streak > 0
         AND DATE(NOW() AT TIME ZONE COALESCE(timezone, 'UTC'))
           - DATE(streak_last_updated AT TIME ZONE COALESCE(timezone, 'UTC')) >= 2`,
    );
    if (!expired.rows.length) return;

    // Split into three groups — each gets different treatment.
    // Shielded users take priority: shield absorbs the miss, grace doesn't apply.
    // Unshielded users entering grace for the first time get a 24h buffer.
    // Users already in grace who missed again get a full reset.
    const shieldedUsers   = expired.rows.filter(user => user.streak_shield);
    const enterGraceUsers = expired.rows.filter(user => !user.streak_shield && !user.streak_in_grace);
    const resetUsers      = expired.rows.filter(user => !user.streak_shield && user.streak_in_grace);

    // Shielded: consume shield, reset the 24h window, streak count preserved.
    // ELITE's shield auto-replenishes immediately — same rule the /fail route
    // already applies when a streak breaks by abandoning an active session.
    // Missing a day with no session at all has to honor the same promise, or
    // ELITE's "auto-replenishes, no re-earning it" is only true some of the time.
    const eliteShielded   = shieldedUsers.filter(user => user.role === "ELITE");
    const nonEliteShielded = shieldedUsers.filter(user => user.role !== "ELITE");
    if (eliteShielded.length) {
      await pool.query(
        `UPDATE users
         SET streak_shield = true, streak_last_updated = NOW()
         WHERE id = ANY($1::int[])`,
        [eliteShielded.map(user => user.id)],
      );
    }
    if (nonEliteShielded.length) {
      await pool.query(
        `UPDATE users
         SET streak_shield = false, streak_last_updated = NOW()
         WHERE id = ANY($1::int[])`,
        [nonEliteShielded.map(user => user.id)],
      );
    }

    // Entering grace: freeze the streak count, give another 24h to come back.
    // streak_last_updated = NOW() restarts the 24h clock from this moment.
    if (enterGraceUsers.length) {
      await pool.query(
        `UPDATE users
         SET streak_in_grace = true, streak_last_updated = NOW()
         WHERE id = ANY($1::int[])`,
        [enterGraceUsers.map(user => user.id)],
      );
    }

    // Already in grace and missed again — reset for real.
    if (resetUsers.length) {
      await pool.query(
        `UPDATE users
         SET streak = 0, streak_in_grace = false
         WHERE id = ANY($1::int[])`,
        [resetUsers.map(user => user.id)],
      );
    }

    for (const user of expired.rows) {
      try {
        pushUserPatch(user.external_id).catch(() => {});
        if (user.streak_shield) {
          await sendExpoPushToUser(user.id, {
            title: "Streak Shield used",
            body:  `Your ${user.streak}-day streak was protected. Complete a session today to keep it.`,
          });
        } else if (!user.streak_in_grace) {
          // First miss — entering grace. Encouraging, not alarming — the title
          // should say the streak is safe, not name the internal mechanism.
          await sendExpoPushToUser(user.id, {
            title: "Streak on hold",
            body:  `Your ${user.streak}-day streak is on hold. Complete one session today to keep it.`,
          });
        } else {
          // Was in grace, missed again — streak resets.
          await sendExpoPushToUser(user.id, {
            title: "Streak reset",
            body:  `${user.streak} ${Number(user.streak) === 1 ? "day" : "days"} was solid. Come back whenever you're ready.`,
          });
        }
      } catch (perUserErr) {
        console.error(`Streak reaper: notify failed for user ${user.id}:`, perUserErr.message);
        captureException(perUserErr, undefined, { context: "cron_streak_reaper_per_user" });
      }
    }

    console.log(`Streak reaper: shielded ${shieldedUsers.length}, grace ${enterGraceUsers.length}, reset ${resetUsers.length}`);
  } catch (err) {
    console.error("Streak reaper error:", err.message);
    captureException(err, undefined, { context: "cron_streak_reaper" });
  }
});
}

module.exports = { registerStreakReaper };
