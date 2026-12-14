// The server charges nothing for a session ended within its first 60 seconds. The app stops
// promising that a little earlier, so a slow request cannot turn the promise into a lie.
const GRACE_PROMISE_MS = 50000;

/** What ending this session now costs, in the words of the confirm step. */
export function sessionEndWarning({ createdAt, streak, hasShield, now }) {
  if (now - Date.parse(createdAt) <= GRACE_PROMISE_MS) return "You only just started, nothing is lost.";
  if (hasShield) return "No XP or credits for this one. Your Streak Shield covers your streak.";
  if (streak > 0) return `No XP or credits for this one, and your ${streak}-day streak resets.`;
  return "No XP or credits for this one.";
}
