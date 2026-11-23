import { useState, useCallback } from "react";
import { shareViewAsImage } from "../utils/shareCard";

// Two frames: one for the wordmark to be drawn, one for it to reach the screen, so
// the screenshot is taken with it in.
function afterNextPaint() {
  return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

/**
 * For a card that can be shared as a picture. The app's name is on the shared
 * picture so people who see it know where it came from, but it has no place on the
 * card while someone is simply looking at it. `wordmarkVisible` is true only while
 * the picture is being taken; use it for the wordmark's opacity, so the card does
 * not change size.
 */
export function useShareWordmark() {
  const [wordmarkVisible, setWordmarkVisible] = useState(false);

  const shareWithWordmark = useCallback(async (viewRef, dialogTitle) => {
    setWordmarkVisible(true);
    try {
      await afterNextPaint();
      await shareViewAsImage(viewRef, dialogTitle);
    } finally {
      setWordmarkVisible(false);
    }
  }, []);

  return { wordmarkVisible, shareWithWordmark };
}
