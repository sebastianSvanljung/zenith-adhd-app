// Timing rules for scheduled Focus Together sessions. Kept in one place because
// the invite routes, the task-linking step in tasks.js, and the mobile screen
// (via the list response) must all agree on them.

// How long after the scheduled time a partner can still show up before the
// app switches from "waiting on them" to a neutral message.
const GRACE_MINUTES = 10;

// How early a session can be started and still count as this scheduled one.
// Without a lower bound, a task started days early could be linked to it.
const EARLY_START_MINUTES = 15;

module.exports = { GRACE_MINUTES, EARLY_START_MINUTES };
