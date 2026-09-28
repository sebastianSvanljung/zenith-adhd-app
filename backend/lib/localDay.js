// "Today" for a player means their own calendar day, not the database's. The database
// clock is UTC, so for someone in Helsinki a session at 01:00 belongs to "yesterday"
// by CURRENT_DATE, and their daily challenge would reset at about 03:00 local instead
// of midnight. The streak and daily_stats already use the player's stored timezone
// (users.timezone); these SQL fragments give every other "today" the same answer.
//
// Both fragments assume the query has the `users` table in scope (as `users`), and that
// the completion time is a plain `completed_at` (a timestamptz on `tasks`). A missing
// timezone falls back to UTC, the same fallback everywhere else.

// The player's calendar date right now.
const LOCAL_TODAY = "(NOW() AT TIME ZONE COALESCE(users.timezone, 'UTC'))::date";

// The player's calendar date on which a task was completed.
const LOCAL_COMPLETED_DAY = "(completed_at AT TIME ZONE COALESCE(users.timezone, 'UTC'))::date";

// The same "today" as text ("2026-09-26"), for sending to the app.
const LOCAL_TODAY_TEXT = "to_char(NOW() AT TIME ZONE COALESCE(users.timezone, 'UTC'), 'YYYY-MM-DD')";

module.exports = { LOCAL_TODAY, LOCAL_COMPLETED_DAY, LOCAL_TODAY_TEXT };
