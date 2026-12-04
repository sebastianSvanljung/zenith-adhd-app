const cron = require("node-cron");
const pool = require("../lib/db.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { captureException } = require("../analytics.js");

function registerFocusTogetherReminders() {

cron.schedule("* * * * *", async () => {
  try {
  
    const reminders = await pool.query(
      `UPDATE focus_together_sessions
       SET reminder_sent_at = NOW()
       WHERE status = 'ACCEPTED'
         AND reminder_sent_at IS NULL
         AND scheduled_at > NOW()
         AND scheduled_at <= NOW() + INTERVAL '5 minutes'
       RETURNING id, creator_id, invitee_id,
                 CEIL(EXTRACT(EPOCH FROM (scheduled_at - NOW())) / 60)::int AS minutes_left,
                 (SELECT username FROM users WHERE id = creator_id) AS creator_username,
                 (SELECT username FROM users WHERE id = invitee_id) AS invitee_username`,
    );
    for (const row of reminders.rows) {
      await sendExpoPushToUser(row.creator_id, {
        title: "Focus Together starts soon",
        body:  `You and ${row.invitee_username} start in ${row.minutes_left} min.`,
        data:  { type: "focus_together_reminder", id: row.id },
      });
      await sendExpoPushToUser(row.invitee_id, {
        title: "Focus Together starts soon",
        body:  `You and ${row.creator_username} start in ${row.minutes_left} min.`,
        data:  { type: "focus_together_reminder", id: row.id },
      });
    }

 
    const starts = await pool.query(
      `UPDATE focus_together_sessions
       SET start_ping_sent_at = NOW()
       WHERE status = 'ACCEPTED'
         AND start_ping_sent_at IS NULL
         AND scheduled_at <= NOW()
         AND scheduled_at > NOW() - INTERVAL '4 minutes'
       RETURNING id, creator_id, invitee_id,
                 (SELECT username FROM users WHERE id = creator_id) AS creator_username,
                 (SELECT username FROM users WHERE id = invitee_id) AS invitee_username`,
    );
    for (const row of starts.rows) {
      await sendExpoPushToUser(row.creator_id, {
        title: "It's time",
        body:  `Start your Focus Together session with ${row.invitee_username}.`,
        data:  { type: "focus_together_start", id: row.id },
      });
      await sendExpoPushToUser(row.invitee_id, {
        title: "It's time",
        body:  `Start your Focus Together session with ${row.creator_username}.`,
        data:  { type: "focus_together_start", id: row.id },
      });
    }

   
    await pool.query(
      `UPDATE focus_together_sessions SET status = 'EXPIRED'
       WHERE status = 'PENDING' AND scheduled_at < NOW() - INTERVAL '1 hour'`,
    );
    await pool.query(
      `UPDATE focus_together_sessions SET status = 'EXPIRED'
       WHERE status = 'ACCEPTED' AND scheduled_at < NOW() - INTERVAL '24 hours'
         AND (creator_task_id IS NULL OR invitee_task_id IS NULL)`,
    );
  } catch (err) {
    console.error("Focus Together reminders cron error:", err.message);
    captureException(err, undefined, { context: "cron_focus_together_reminders" });
  }
});
}

module.exports = { registerFocusTogetherReminders };
