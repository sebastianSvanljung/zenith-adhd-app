import { describeSelection } from "../services/deepFocus";

/**
 * What the running session says about Deep Focus, or null for a session without it.
 * It only says apps are closed when nothing stands in the way of that being true.
 */
export function getSessionDeepFocus({ record, sessionId, isPaused, access, counts, blockFailed }) {
  if (!record || record.sessionId !== String(sessionId)) return null;

  if (record.turnedOff) {
    // Turning on during a pause would not schedule the apps to close again.
    return { state: "off", text: "Deep Focus is off for this session", action: isPaused ? null : "Turn on" };
  }
  if (access !== "approved") {
    return { state: "noAccess", text: "Screen Time access is off. Apps are open", action: "Allow again" };
  }
  if (counts.apps + counts.categories + counts.websites === 0) {
    return { state: "nothingChosen", text: "No apps chosen, nothing is closed", action: "Choose apps" };
  }
  if (isPaused) return { state: "paused", text: "Apps are open while you pause", action: "Turn off" };
  if (blockFailed) return { state: "failed", text: "Could not close your apps", action: "Try again" };

  return { state: "closed", text: `${describeSelection(counts)} closed`, action: "Turn off" };
}
