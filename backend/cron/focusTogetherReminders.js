const cron = require("node-cron");
const pool = require("../lib/db.js");
const { sendExpoPushToUser } = require("../lib/push.js");

function registerFocusTogetherReminders() {
cron.schedule("*/5 * * * *", async () => {
  try {
    // ── Reminder, about 15 min out ──
    // Idempotent the same way sessionExpiry's halfway ping is: flip the
    // *_sent_at column in the same UPDATE...RETURNING that selects the rows,
    // so a second tick within the same window can never double-send.
    // The cron ticks every 5 minutes, so every window below is wider than 5
    // minutes. A narrower one would let a session fall between two ticks and
    // never get its notification; the sent_at flag absorbs any overlap.
    const reminders = await pool.query(
      `UPDATE focus_together_sessions
       SET reminder_sent_at = NOW()
       WHERE status = 'ACCEPTED'
         AND reminder_sent_at IS NULL
         AND scheduled_at BETWEEN NOW() + INTERVAL '11 minutes' AND NOW() + INTERVAL '17 minutes'
       RETURNING id, creator_id, invitee_id,
                 (SELECT username FROM users WHERE id = creator_id) AS creator_username,
                 (SELECT username FROM users WHERE id = invitee_id) AS invitee_username`,
    );
    for (const row of reminders.rows) {
      await sendExpoPushToUser(row.creator_id, {
        title: "Focus Together starts soon",
        body:  `You and ${row.invitee_username} start in about 15 minutes.`,
        data:  { type: "focus_together_reminder", id: row.id },
      });
      await sendExpoPushToUser(row.invitee_id, {
        title: "Focus Together starts soon",
        body:  `You and ${row.creator_username} start in about 15 minutes.`,
        data:  { type: "focus_together_reminder", id: row.id },
      });
    }

    // ── Start-time ping, around scheduled_at itself ──
    const starts = await pool.query(
      `UPDATE focus_together_sessions
       SET start_ping_sent_at = NOW()
       WHERE status = 'ACCEPTED'
         AND start_ping_sent_at IS NULL
         AND scheduled_at BETWEEN NOW() - INTERVAL '3 minutes' AND NOW() + INTERVAL '3 minutes'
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
  }
});
}

module.exports = { registerFocusTogetherReminders };
