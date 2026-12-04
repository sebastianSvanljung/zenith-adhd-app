const cron = require("node-cron");
const pool = require("../lib/db.js");
const { pushUserPatch } = require("../lib/realtime.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { captureException } = require("../analytics.js");

function registerStreakReaper() {
  cron.schedule("0 * * * *", async () => {
    try {
      const expired = await pool.query(
        `SELECT id, external_id, username, streak, streak_shield, streak_in_grace, COALESCE(role, 'FREE') AS role
       FROM users
       WHERE streak > 0
         AND DATE(NOW() AT TIME ZONE COALESCE(timezone, 'UTC'))
           - DATE(streak_last_updated AT TIME ZONE COALESCE(timezone, 'UTC')) >= 2`,
      );
      if (!expired.rows.length) return;

      const shieldedUsers = expired.rows.filter((user) => user.streak_shield);
      const enterGraceUsers = expired.rows.filter(
        (user) => !user.streak_shield && !user.streak_in_grace,
      );
      const resetUsers = expired.rows.filter(
        (user) => !user.streak_shield && user.streak_in_grace,
      );

      const eliteShielded = shieldedUsers.filter(
        (user) => user.role === "ELITE",
      );
      const nonEliteShielded = shieldedUsers.filter(
        (user) => user.role !== "ELITE",
      );
      if (eliteShielded.length) {
        await pool.query(
          `UPDATE users
         SET streak_shield = true, streak_last_updated = NOW()
         WHERE id = ANY($1::int[])`,
          [eliteShielded.map((user) => user.id)],
        );
      }
      if (nonEliteShielded.length) {
        await pool.query(
          `UPDATE users
         SET streak_shield = false, streak_last_updated = NOW()
         WHERE id = ANY($1::int[])`,
          [nonEliteShielded.map((user) => user.id)],
        );
      }

      if (enterGraceUsers.length) {
        await pool.query(
          `UPDATE users
         SET streak_in_grace = true, streak_last_updated = NOW()
         WHERE id = ANY($1::int[])`,
          [enterGraceUsers.map((user) => user.id)],
        );
      }

      if (resetUsers.length) {
        await pool.query(
          `UPDATE users
         SET streak = 0, streak_in_grace = false
         WHERE id = ANY($1::int[])`,
          [resetUsers.map((user) => user.id)],
        );
      }

      for (const user of expired.rows) {
        try {
          pushUserPatch(user.external_id).catch(() => {});
          if (user.streak_shield) {
            await sendExpoPushToUser(user.id, {
              title: "Streak Shield used",
              body: `Your ${user.streak}-day streak was protected. Complete a session today to keep it.`,
            });
          } else if (!user.streak_in_grace) {
            await sendExpoPushToUser(user.id, {
              title: "Streak on hold",
              body: `Your ${user.streak}-day streak is on hold. Complete one session today to keep it.`,
            });
          } else {
            await sendExpoPushToUser(user.id, {
              title: "Streak reset",
              body: `${user.streak} ${Number(user.streak) === 1 ? "day" : "days"} was solid. Come back whenever you're ready.`,
            });
          }
        } catch (perUserErr) {
          console.error(
            `Streak reaper: notify failed for user ${user.id}:`,
            perUserErr.message,
          );
          captureException(perUserErr, undefined, {
            context: "cron_streak_reaper_per_user",
          });
        }
      }

      console.log(
        `Streak reaper: shielded ${shieldedUsers.length}, grace ${enterGraceUsers.length}, reset ${resetUsers.length}`,
      );
    } catch (err) {
      console.error("Streak reaper error:", err.message);
      captureException(err, undefined, { context: "cron_streak_reaper" });
    }
  });
}

module.exports = { registerStreakReaper };
