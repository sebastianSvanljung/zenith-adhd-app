import { useEffect, useState } from "react";
import { AppState } from "react-native";

// How long the app must have been in front, undisturbed, before we take it that no system box
// is about to cover it. Apple's box can arrive just after the purchase is reported.
export const SYSTEM_DIALOG_SETTLE_MS = 700;

/**
 * For taking turns with Apple's own "You're all set" box: while `waiting`, this turns true once
 * the app has been active for a moment without interruption. iOS marks the app inactive while a
 * system box covers it, which starts the wait again.
 *
 * Whether that particular box does so has not been seen on a device yet, which is why each
 * state is logged: one sandbox purchase on a development build will show it.
 *
 * @param {boolean} waiting
 */
export function useAfterSystemDialog(waiting) {
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    setSettled(false);
    if (!waiting) return undefined;

    let timer;
    const follow = (appState) => {
      console.log(`[PlanMoment] app state: ${appState}`);
      clearTimeout(timer);
      if (appState === "active") timer = setTimeout(() => setSettled(true), SYSTEM_DIALOG_SETTLE_MS);
    };

    follow(AppState.currentState);
    const subscription = AppState.addEventListener("change", follow);
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [waiting]);

  return settled;
}
