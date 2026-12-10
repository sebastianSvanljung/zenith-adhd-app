import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { blockChosenApps, pauseBlocking, unblockApps, isBlocking, forgetChosenApps } from "../services/deepFocus";
import { planDeepFocus } from "../utils/deepFocusPlan";

// Kept on the phone, so turning blocking off works without a connection.
const RECORD_KEY = "zenith_deep_focus_session";

/** Returns false when the apps should be closed and are not. */
function applyPlan(plan, record) {
  try {
    if (plan.action === "block") return blockChosenApps(plan.until) !== false;
    if (plan.action === "pause") pauseBlocking(plan.reblockAt, plan.until);
    else if (record || isBlocking()) unblockApps();
  } catch (blockError) {
    // Open is the safe side to fail on.
    console.warn("[useDeepFocus] iOS refused:", blockError?.message);
    unblockApps();
    return plan.action !== "block";
  }
  return true;
}

/** For sign-out: unblocks, and forgets both the session and the chosen apps. */
export async function forgetDeepFocus() {
  forgetChosenApps();
  await AsyncStorage.removeItem(RECORD_KEY).catch(() => {});
}

/**
 * Keeps the blocking in step with the session: on every change to it, and each time Tamiro
 * comes back to the front. Does nothing until the sessions have been loaded, because an
 * empty list before that does not mean there is no session.
 */
export function useDeepFocus({ contracts, contractsLoaded, maxPauseSeconds }) {
  // undefined until read from the phone, null when there is none.
  const [record, setRecord] = useState(undefined);
  const [blockFailed, setBlockFailed] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(RECORD_KEY)
      .then(stored => JSON.parse(stored))
      .catch(() => null)
      .then(storedRecord => setRecord(current => (current === undefined ? storedRecord : current)));
  }, []);

  const saveRecord = useCallback((nextRecord) => {
    setRecord(nextRecord);
    const write = nextRecord
      ? AsyncStorage.setItem(RECORD_KEY, JSON.stringify(nextRecord))
      : AsyncStorage.removeItem(RECORD_KEY);
    write.catch(() => {});
  }, []);

  useEffect(() => {
    if (!contractsLoaded || record === undefined) return;

    let endTimer;
    const sync = () => {
      const plan = planDeepFocus({ record, contracts, maxPauseSeconds, now: Date.now() });
      setBlockFailed(!applyPlan(plan, record));
      // iOS is not dependable about lifting a block, so a session that ends on screen is opened here too.
      clearTimeout(endTimer);
      if (plan.action === "block") endTimer = setTimeout(sync, plan.until - Date.now() + 500);
      if (plan.action === "end" && record) saveRecord(null);
    };

    sync();
    const subscription = AppState.addEventListener("change", appState => {
      if (appState === "active") sync();
    });
    return () => {
      clearTimeout(endTimer);
      subscription.remove();
    };
  }, [record, contracts, contractsLoaded, maxPauseSeconds, saveRecord]);

  const turnOn = useCallback((sessionId) => saveRecord({ sessionId: String(sessionId), turnedOff: false }), [saveRecord]);
  const turnOff = useCallback((sessionId) => saveRecord({ sessionId: String(sessionId), turnedOff: true }), [saveRecord]);

  return { record, blockFailed, turnOn, turnOff };
}
