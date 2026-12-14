/**
 * What should happen to the chosen apps right now.
 *
 * record is the session Deep Focus was turned on for, { sessionId, turnedOff }, or null.
 * Returns one of:
 *   { action: "block", until }             closed until the session ends
 *   { action: "pause", reblockAt, until }  open now, closed again when the pause runs out
 *   { action: "open" }                     open, but the session still counts as Deep Focus
 *   { action: "end" }                      open, and the record is no longer needed
 */
export function planDeepFocus({ record, contracts, maxPauseSeconds, now }) {
  const session = record && contracts.find(contract => String(contract.id) === record.sessionId);
  if (!session) return { action: "end" };
  if (record.turnedOff) return { action: "open" };

  // An unreadable date compares as false everywhere below, which leaves the apps open.
  const deadline = Date.parse(session.deadline);
  if (!session.paused_at) {
    return deadline > now ? { action: "block", until: deadline } : { action: "open" };
  }

  // Resuming pushes the deadline by the pause taken, at most by what is left of the allowance.
  const pauseMillisecondsLeft = Math.max(0, maxPauseSeconds - Number(session.pause_seconds_used || 0)) * 1000;
  const reblockAt = Date.parse(session.paused_at) + pauseMillisecondsLeft;
  const until = deadline + pauseMillisecondsLeft;

  if (!(until > now)) return { action: "open" };
  return reblockAt > now ? { action: "pause", reblockAt, until } : { action: "block", until };
}
