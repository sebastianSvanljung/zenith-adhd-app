import { HOME_SURFACE } from "../constants/layout";

/**
 * The see-through background of a card on Home: the given card colour at the shared strength,
 * so the sky colours every card by the same amount.
 *
 * @param {string} hex  a six-digit colour such as "#18232e"
 */
export function homeSurface(hex) {
  const alpha = Math.round(HOME_SURFACE.strength * 255).toString(16).padStart(2, "0");
  return `${hex}${alpha}`;
}
