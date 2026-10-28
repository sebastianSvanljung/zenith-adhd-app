const cron = require("node-cron");
const pool = require("../lib/db.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { captureException } = require("../analytics.js");

function registerFocusTogetherReminders() {
// Every minute, so the "it's time" push lands right when the Start button opens.
// Each query below is cheap (indexed on status and time) and sends at most once.
cron.schedule("* * * * *", async () => {
  try {
    // ── Reminder, within the last 5 min before the start ──
    // Idempotent the same way sessionExpiry's halfway ping is: flip the
    // *_sent_at column in the same UPDATE...RETURNING that selects the rows,
    // so a second tick within the same window can never double-send.
    // The window is "anything starting in the next 5 minutes that hasn't been
    // reminded yet", not one narrow slice, so a missed tick (a restart, a slow
    // query) doesn't lose the notification, and a session accepted with only 3
    // minutes to go still gets a reminder. The message states the real minutes
    // left for that reason.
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

    // ── Start-time ping, from scheduled_at onward — never before it, because the
    // Start button opens exactly at the scheduled time and a push that arrived
    // early would send someone to a button that is still locked. ──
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

    // ── Expiry sweep ──
    // PENDING invites nobody responded to before their time, and ACCEPTED
    // ones neither side ever linked a real task to, just age out quietly —
    // no push, no penalty, they simply stop showing up as "upcoming".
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
