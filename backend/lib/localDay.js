

// The player's calendar date right now.
const LOCAL_TODAY = "(NOW() AT TIME ZONE COALESCE(users.timezone, 'UTC'))::date";

// The player's calendar date on which a task was completed.
const LOCAL_COMPLETED_DAY = "(completed_at AT TIME ZONE COALESCE(users.timezone, 'UTC'))::date";

// The same "today" as text ("2026-09-26"), for sending to the app.
const LOCAL_TODAY_TEXT = "to_char(NOW() AT TIME ZONE COALESCE(users.timezone, 'UTC'), 'YYYY-MM-DD')";

module.exports = { LOCAL_TODAY, LOCAL_COMPLETED_DAY, LOCAL_TODAY_TEXT };
