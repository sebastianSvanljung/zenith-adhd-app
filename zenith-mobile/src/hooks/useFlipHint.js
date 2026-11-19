import { useState, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Whether to show the "tap a card" hint: until this person has turned a card over once,
 * remembered per account on this device. Nothing shows until the stored answer has been
 * read, so the hint never flashes up for someone who has already learned it.
 */
export function useFlipHint(userId) {
  const [seen, setSeen] = useState(null);
  const storageKey = `zenith_achievements_flip_hint_${userId ?? "anonymous"}`;

  useEffect(() => {
    let stillMounted = true;
    AsyncStorage.getItem(storageKey)
      .then(stored => { if (stillMounted) setSeen(stored === "seen"); })
      .catch(() => { if (stillMounted) setSeen(false); });
    return () => { stillMounted = false; };
  }, [storageKey]);

  const markSeen = useCallback(() => {
    setSeen(true);
    AsyncStorage.setItem(storageKey, "seen").catch(() => {});
  }, [storageKey]);

  return { showHint: seen === false, markSeen };
}
