import { COLORS } from "../constants/colors";
import { tintOnto } from "./tintOnto";

const CARD_TINT = 0.08;

/**
 * The card colour: the app's surface with 8 percent of the person's theme accent mixed in. It
 * is opaque on purpose, so nothing behind a card can ever lower the contrast of its text.
 *
 * @param {string} [accentColor]
 */
export function popupCardColor(accentColor) {
  return tintOnto(COLORS.surface, accentColor ?? COLORS.accent, CARD_TINT);
}
