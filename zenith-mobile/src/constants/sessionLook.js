// Colours of the running session screen. The whole sky is dimmed so that white text stays
// readable at every hour and on every theme (see __tests__/sessionContrast.test.js).
export const SESSION_DIM      = "rgba(0,0,0,0.5)";
export const SESSION_PANEL    = "rgba(0,0,0,0.45)";
export const SESSION_TEXT     = "#ffffff";
export const SESSION_TEXT_SOFT = "rgba(255,255,255,0.85)";
export const PAUSED_TIMER     = "rgba(255,255,255,0.6)";

export const RING_DISC         = "rgba(0,0,0,0.45)";
export const RING_TRACK        = "rgba(0,0,0,0.6)";
export const RING_AURORA       = ["#2dd4bf", "#8b5cf6"];
export const RING_AURORA_SCRIM = "rgba(7,10,38,0.7)";

// The last seconds turn red and beat once a second. Lighter than the app's usual red,
// which cannot be read on a bright sky.
export const FINAL_SECONDS     = 10;
export const FINAL_SECONDS_RED = "#ff6b6b";
