function channelsOf(hexColor) {
  const digits = hexColor.replace("#", "");
  return [0, 2, 4].map(start => parseInt(digits.slice(start, start + 2), 16));
}

/**
 * Mixes `amount` (0 to 1) of one colour into another and returns a solid hex colour.
 * React Native has no color-mix, and a see-through tint would let the sky show
 * through a card, so celebration cards compute their colour here instead.
 * Both colours must be 6-digit hex such as "#0f1420".
 *
 * @param {string} baseHex
 * @param {string} tintHex
 * @param {number} amount
 * @returns {string}
 */
export function tintOnto(baseHex, tintHex, amount) {
  const base = channelsOf(baseHex);
  const tint = channelsOf(tintHex);

  const mixed = base.map((baseChannel, index) => Math.round(baseChannel * (1 - amount) + tint[index] * amount));
  return `#${mixed.map(channel => channel.toString(16).padStart(2, "0")).join("")}`;
}
