import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

/**
 * Seconds left in a session, read from the clock on every tick. Subtracting one
 * per tick instead falls behind, because no timer fires exactly on time.
 *
 * @param {{ deadline?: string, pausedAt?: string | null, fallbackSeconds: number, onFinished?: () => void }} options
 * @returns {number}
 */
export function useCountdown({ deadline, pausedAt, fallbackSeconds, onFinished }) {
  const deadlineMs = Date.parse(deadline);
  const pausedAtMs = Date.parse(pausedAt);
  const isPaused = !Number.isNaN(pausedAtMs);

  const [, setTick] = useState(0);
  const redraw = () => setTick(tick => tick + 1);

  const secondsLeft = Number.isNaN(deadlineMs)
    ? fallbackSeconds
    : Math.max(0, Math.ceil((deadlineMs - (isPaused ? pausedAtMs : Date.now())) / 1000));
  const isRunning = !isPaused && !Number.isNaN(deadlineMs) && secondsLeft > 0;

  useEffect(() => {
    if (!isRunning) return undefined;
    // Wake just as the displayed second changes.
    const timer = setTimeout(redraw, (deadlineMs - Date.now()) % 1000 || 1000);
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") redraw();
    });
    return () => subscription.remove();
  }, []);

  const wasRunning = useRef(isRunning);
  useEffect(() => {
    if (wasRunning.current && secondsLeft === 0) onFinished?.();
    wasRunning.current = isRunning;
  });

  return secondsLeft;
}
