// The rules for a scheduled Focus Together session on the phone: when its card shows
// on the Dashboard, when it starts by itself, and when it can still be re-rolled.
//
// Plain functions of their inputs, with no React or app imports, on purpose: every
// branch can be tested with made-up times. It is CommonJS for the same reason: the
// backend's Jest setup is the only test runner in the repo, and it can load this file
// as it is (see backend/tests/scheduledSession.test.js).
//
// Every time here is "now" on the SERVER's clock (see clockOffsetMs), never the
// phone's, so a phone set minutes fast or slow starts when the server does.

const MINUTE_MS = 60 * 1000;

// The card appears this long before the start, and not a moment earlier: it is for
// "almost time", not a calendar.
const DASHBOARD_LEAD_MINUTES = 15;

// Starting by itself only happens this long after the start time at most. It covers a
// slow tick or a phone woken by the "it's time" notification a few seconds late. Anyone
// who opens the app later than that gets the Begin button instead of a session that
// begins the moment the screen lights up.
const AUTO_START_WINDOW_SECONDS = 30;

function startTimeMs(session) {
  return new Date(session.scheduledAt).getTime();
}

// How far the server's clock is ahead of the phone's (negative when behind).
// The response took time to travel, so the server's reading is compared with the
// middle of the request rather than either end.
function clockOffsetMs({ serverNow, requestSentAtMs, responseReceivedAtMs }) {
  const serverNowMs = new Date(serverNow).getTime();
  if (Number.isNaN(serverNowMs)) return 0;
  return serverNowMs - (requestSentAtMs + responseReceivedAtMs) / 2;
}

// The one accepted session, not yet started by this person, whose card belongs on the
// Dashboard right now: from shortly before the start until the grace period is over.
// If two overlap, the earlier one wins.
function pickDashboardSession(sessions, nowMs) {
  const candidates = sessions.filter((session) => {
    if (session.status !== "ACCEPTED" || session.selfTaskId) return false;
    const start = startTimeMs(session);
    return nowMs >= start - DASHBOARD_LEAD_MINUTES * MINUTE_MS
      && nowMs <= start + session.graceMinutes * MINUTE_MS;
  });
  candidates.sort((candidateA, candidateB) => startTimeMs(candidateA) - startTimeMs(candidateB));
  return candidates[0] ?? null;
}

// Whether the Begin button works yet (the server enforces the same moment).
function isStartOpen(session, nowMs) {
  return nowMs >= startTimeMs(session) - session.earlyStartMinutes * MINUTE_MS;
}

// The accepted session, not yet started by this person, that currently stops them from
// starting a session of their own: from a few minutes before its start until the start
// itself. After that a solo session can no longer collide with it, so the lock ends.
// The server refuses such a start too; this only lets the app say so up front instead
// of after a tap. Same boundaries as the server's query.
function findStartLock(sessions, nowMs) {
  return sessions.find((session) => {
    if (session.status !== "ACCEPTED" || session.selfTaskId) return false;
    const start = startTimeMs(session);
    return nowMs >= start - session.startLockMinutes * MINUTE_MS && nowMs < start;
  }) ?? null;
}

// Whether the session should start on its own right now. Starting puts a stake on
// the line, so it only happens when everything is clearly fine:
//  - the app is open and in front of the person (a locked or closed phone can't
//    start anything, and the notification plus the Begin button cover that);
//  - nothing else is running, and nothing else is on screen (`paused`: onboarding,
//    What's New) that a new full-screen session could get stuck behind;
//  - the person didn't say "not now", and it hasn't already been tried once (a
//    failure is shown once and left to the Begin button, never retried in a loop);
//  - the server hasn't switched it off (`autoStartEnabled`), the remote off switch
//    for a build that can't be patched over the air.
function shouldAutoStart({ session, nowMs, autoStartEnabled, appIsActive, hasActiveTask, paused, skippedIds, attemptedIds }) {
  if (!session || session.status !== "ACCEPTED" || session.selfTaskId) return false;
  if (!autoStartEnabled || !appIsActive || hasActiveTask || paused) return false;
  if (skippedIds.includes(session.id) || attemptedIds.has(session.id)) return false;

  const millisecondsSinceStart = nowMs - startTimeMs(session);
  return millisecondsSinceStart >= 0 && millisecondsSinceStart <= AUTO_START_WINDOW_SECONDS * 1000;
}

// Re-rolling changes the assignment for both people, so it stops as soon as either
// has started, when the re-rolls are used up, and shortly before the start (the server
// enforces the same cut-off), leaving both phones time to show the final assignment.
function canReroll(session, nowMs) {
  if (session.rerollsLeft <= 0 || session.selfTaskId || session.partnerTaskId) return false;
  return nowMs < startTimeMs(session) - session.rerollCutoffMinutes * MINUTE_MS;
}

// True once the grace period is over: nobody is expected to start this one any more.
function hasPassed(session, nowMs) {
  return nowMs > startTimeMs(session) + session.graceMinutes * MINUTE_MS;
}

// 272000 -> "4:32". Never negative.
function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

module.exports = {
  DASHBOARD_LEAD_MINUTES,
  AUTO_START_WINDOW_SECONDS,
  startTimeMs,
  clockOffsetMs,
  pickDashboardSession,
  isStartOpen,
  findStartLock,
  shouldAutoStart,
  canReroll,
  hasPassed,
  formatCountdown,
};
