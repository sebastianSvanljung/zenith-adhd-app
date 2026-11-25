import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "./useReducedMotion";
import { launchHandoffMs } from "../utils/launchTone";

/**
 * Whether the launch screen is in its hand-off: the app is ready and mounted, and the launch
 * screen is finishing and melting away on top of it.
 *
 * It must be true in the very render that the app first appears. If it came a frame later, the
 * live app would show for a moment with nothing over it and the launch screen would then pop
 * back, which is a flicker. So the change is worked out while rendering, not in an effect.
 *
 * @param {boolean} showingLaunchScreen
 * @returns {boolean}
 */
export function useLaunchVeil(showingLaunchScreen) {
  const reduceMotion = useReducedMotion();
  const shownSince = useRef(Date.now());
  const [phase, setPhase] = useState(showingLaunchScreen ? "showing" : "idle");
  const [handoffMs, setHandoffMs] = useState(0);

  if (showingLaunchScreen && phase !== "showing") {
    shownSince.current = Date.now();
    setPhase("showing");
  } else if (!showingLaunchScreen && phase === "showing") {
    const duration = launchHandoffMs({ visibleMs: Date.now() - shownSince.current, reduceMotion });
    setHandoffMs(duration);
    setPhase(duration > 0 ? "leaving" : "idle");
  }

  useEffect(() => {
    if (phase !== "leaving") return undefined;
    const timer = setTimeout(() => setPhase("idle"), handoffMs);
    return () => clearTimeout(timer);
  }, [phase, handoffMs]);

  return phase === "leaving";
}
