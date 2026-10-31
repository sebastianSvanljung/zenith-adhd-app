// The little sky shown on a Shop theme tile, worked out from the theme's own two
// colors so it can never drift from the real theme. Both ends are warmed toward the
// accent (the real sky is nearly black, which would make every tile look the same from
// a distance), the bottom most of all.
//
// Plain functions with no React imports, CommonJS, so the backend's Jest can test them
// (see backend/tests/themePreview.test.js).

function hexToRgb(hex) {
  const value = String(hex).replace("#", "");
  const full  = value.length === 3 ? value.split("").map(character => character + character).join("") : value;
  return [0, 2, 4].map(start => parseInt(full.slice(start, start + 2), 16));
}

// A color part of the way from `from` to `to` (0 is all `from`, 1 is all `to`).
function mixHex(from, to, amount) {
  const start = hexToRgb(from);
  const end   = hexToRgb(to);
  const mixed = start.map((channel, index) => Math.round(channel + (end[index] - channel) * amount));
  return "#" + mixed.map(channel => channel.toString(16).padStart(2, "0")).join("");
}

// [top, bottom] for a vertical gradient.
/** @returns {[string, string]} */
function skyGradientFor(themeData, topWarmth = 0.3, bottomWarmth = 0.85) {
  return [
    mixHex(themeData.skyCore, themeData.accent, topWarmth),
    mixHex(themeData.skyCore, themeData.accent, bottomWarmth),
  ];
}

module.exports = { mixHex, skyGradientFor };
