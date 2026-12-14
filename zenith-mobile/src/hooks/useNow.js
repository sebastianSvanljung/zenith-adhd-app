import { useState, useEffect } from "react";

/** The current time, refreshed while the screen stays open. */
export function useNow(everyMs = 30000) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);

  return now;
}
