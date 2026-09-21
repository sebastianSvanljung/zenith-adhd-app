// Timing rules for scheduled Focus Together sessions. Kept in one place because
// the invite routes, the task-linking step in tasks.js, and the mobile screen
// (via the list response) must all agree on them.

// How long after the scheduled time a partner can still show up before the
// app switches from "waiting on them" to a neutral message.
const GRACE_MINUTES = 10;

// How many minutes before the scheduled time the Start button opens. Zero: both
// people start at the same moment, so nobody starts alone and waits.
const EARLY_START_MINUTES = 0;

// How much earlier than that the server still accepts a start as this scheduled
// session. The button opens on the phone's clock and the server checks its own, so
// without some slack a phone running a minute fast would start a session that then
// silently fails to link. Still small, so a task started long before can't link.
const LINK_TOLERANCE_MINUTES = 2;

// The skill and task a session is assigned are shared, so a re-roll by one person
// changes the session for the other. Either person may do it, but only a few times
// in total so it can't turn into a skill picker or a back-and-forth.
const MAX_REROLLS = 3;

// Re-rolling locks this many minutes before the start. Both phones refresh every 10
// seconds, so the final assignment is on both screens for a while before the session
// begins on it, and nobody starts on something they never saw.
const REROLL_CUTOFF_MINUTES = 2;

// From this many minutes before a scheduled session until its start time, starting a
// different session is refused. One started in that time would still be running at the
// start, the scheduled start would be turned away (only one session at a time), and the
// friend would wait alone. The lock ends at the start time on purpose: after it there is
// nothing left to collide with, and a person locked out with no easy way out (the only
// exit would be cancelling the session on their friend) is worse than the collision.
const START_LOCK_MINUTES = 5;

module.exports = {
  GRACE_MINUTES, EARLY_START_MINUTES, LINK_TOLERANCE_MINUTES, MAX_REROLLS, REROLL_CUTOFF_MINUTES,
  START_LOCK_MINUTES,
};
