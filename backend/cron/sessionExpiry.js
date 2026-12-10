const cron = require("node-cron");
const pool = require("../lib/db.js");
const { pushUserPatch } = require("../lib/realtime.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { sessionExpiringCopy, halfwayCopy, rewardExpiredCopy } = require("../lib/notificationCopy.js");
const { captureException } = require("../analytics.js");

function registerSessionExpiry() {
cron.schedule("*/5 * * * *", async () => {
  try {

    const warned = await pool.query(
      `SELECT tasks.id, tasks.title, tasks.user_id, users.id AS db_user_id
       FROM tasks
       JOIN users ON users.id::text = tasks.user_id::text
       WHERE tasks.status  = 'ACTIVE'
         AND tasks.deadline < NOW() - INTERVAL '23 minutes'
         AND tasks.deadline > NOW() - INTERVAL '27 minutes'`,
    );
    for (const task of warned.rows) {
      await sendExpoPushToUser(task.db_user_id, sessionExpiringCopy(task.title));
    }


    const halfway = await pool.query(
      `UPDATE tasks
       SET halfway_ping_sent = true
       WHERE status = 'ACTIVE'
         AND halfway_ping_sent = false
         AND duration_minutes != 5
         AND deadline - ((duration_minutes * 0.5)::text || ' minutes')::interval <= NOW()
       RETURNING id, title, user_id,
                 (SELECT id FROM users WHERE id::text = user_id::text) AS db_user_id`,
    );
    
    const HALFWAY_PING_DAILY_CAP = 3;
    const halfwayUserIds = [...new Set(halfway.rows.map(halfwayTask => halfwayTask.db_user_id))];
    const priorPingCounts = new Map();
    if (halfwayUserIds.length) {
      const priorCountsRes = await pool.query(
        `SELECT user_id::int AS db_user_id, COUNT(*)::int AS ping_count
         FROM tasks
         WHERE halfway_ping_sent = true
           AND deadline::date = CURRENT_DATE
           AND user_id::int = ANY($1::int[])
           AND id <> ALL($2::int[])
         GROUP BY user_id`,
        [halfwayUserIds, halfway.rows.map(halfwayTask => halfwayTask.id)],
      );
      for (const row of priorCountsRes.rows) priorPingCounts.set(row.db_user_id, row.ping_count);
    }

    for (const task of halfway.rows) {
      try {
        const pingsToday = priorPingCounts.get(task.db_user_id) ?? 0;
        if (pingsToday >= HALFWAY_PING_DAILY_CAP) continue;
        priorPingCounts.set(task.db_user_id, pingsToday + 1);

        await sendExpoPushToUser(task.db_user_id, halfwayCopy(task.title));
      } catch (perTaskErr) {
        console.error(`Session expiry: halfway ping failed for task ${task.id}:`, perTaskErr.message);
        captureException(perTaskErr, undefined, { context: "cron_session_expiry_halfway_ping" });
      }
    }

    
    const abandoned = await pool.query(
      `UPDATE tasks
       SET status = 'FAILED'
       WHERE status  = 'ACTIVE'
         AND deadline < NOW() - INTERVAL '30 minutes'
         AND (paused_at IS NULL OR deadline < NOW() - INTERVAL '45 minutes')
       RETURNING id, title, user_id,
                 (SELECT id FROM users WHERE id::text = user_id::text) AS db_user_id,
                 (SELECT external_id FROM users WHERE id::text = user_id::text) AS external_id`,
    );
    for (const task of abandoned.rows) {
      try {
        await pool.query("UPDATE users SET strikes = COALESCE(strikes, 0) + 1 WHERE id = $1", [task.db_user_id]);
        pushUserPatch(task.external_id).catch(() => {});
        await sendExpoPushToUser(task.db_user_id, rewardExpiredCopy(task.title));
      } catch (perTaskErr) {
        console.error(`Session expiry: strike/notify failed for task ${task.id}:`, perTaskErr.message);
        captureException(perTaskErr, task.external_id, { context: "cron_session_expiry_abandoned" });
      }
    }

    if (warned.rows.length || abandoned.rows.length || halfway.rows.length) {
      console.log(`Session expiry: ${halfway.rows.length} halfway pinged, ${warned.rows.length} warned, ${abandoned.rows.length} auto-failed`);
    }
  } catch (err) {
    console.error("Session expiry cron error:", err.message);
    captureException(err, undefined, { context: "cron_session_expiry" });
  }
});
}

module.exports = { registerSessionExpiry };
