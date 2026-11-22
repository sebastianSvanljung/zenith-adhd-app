import { useState, useRef, useCallback, useEffect } from "react";

// iOS can refuse to open a modal while the previous one is still sliding away,
// so the next celebration waits this long after one closes.
const SETTLE_BETWEEN_MS = 500;

// Shows full-screen celebrations (level-up, streak milestone) one at a time, in
// the order they were given, however each one is closed. A dismissal only ever
// closes the current one, so nothing waiting behind it can be lost.
//
//   show(items)            adds celebrations; the first opens right away if nothing is open
//   dismiss()              closes the current one; the next opens after a short pause
//   afterCelebrations(fn)  runs fn once nothing is open or waiting (at once if idle)
export function useCelebrationQueue() {
  const [current, setCurrent] = useState(null);

  const phase         = useRef("idle");   // "idle" | "showing" | "settling"
  const waiting       = useRef([]);
  const afterCallbacks = useRef([]);
  const settleTimer   = useRef(null);

  const openNext = useCallback(() => {
    const next = waiting.current.shift();
    if (next) {
      phase.current = "showing";
      setCurrent(next);
      return;
    }

    phase.current = "idle";
    const callbacks = afterCallbacks.current;
    afterCallbacks.current = [];
    callbacks.forEach(callback => callback());
  }, []);

  const show = useCallback((items) => {
    waiting.current.push(...items.filter(Boolean));
    if (phase.current === "idle") openNext();
  }, [openNext]);

  const dismiss = useCallback(() => {
    if (phase.current !== "showing") return;
    phase.current = "settling";
    setCurrent(null);
    settleTimer.current = setTimeout(openNext, SETTLE_BETWEEN_MS);
  }, [openNext]);

  const afterCelebrations = useCallback((callback) => {
    if (phase.current === "idle") callback();
    else afterCallbacks.current.push(callback);
  }, []);

  useEffect(() => () => clearTimeout(settleTimer.current), []);

  return { current, show, dismiss, afterCelebrations };
}
