// The icon's night sky, top and bottom: the launch screen's ground and the default theme's night.
/** @type {[string, string]} */
export const AURORA_NIGHT = ["#130a30", "#35176c"];

// The T on the launch screen before the app is ready: gray with a touch of the sky's indigo.
export const LAUNCH_T_GRAY = "#8a84a8";

export const COLORS = {
  bg:         "#090c13",
  surface:    "#0f1420",
  border:     "rgba(255,255,255,0.07)",
  text:       "#e8eaf0",
  textMuted:  "rgba(255,255,255,0.7)",
  accent:     "#7fd2cf",
  gold:       "#fbbf24",
  red:        "#ef4444",
  // Error text and error borders on the dark auth panel. COLORS.red measured only
  // 3.22:1 there; this light red clears 5:1 and matches the website's --danger-text.
  dangerText: "#fca5a5",
  green:      "#22c55e",
  onAccent:   "#030712",
  white:      "#ffffff",
  textSoft:   "rgba(255,255,255,0.8)",
  deepFocusLink: "#a5ebe8",
  // The streak flame and the Streak Shield, used by the Dashboard, the stat bar and
  // the streak celebrations.
  streak:     "#fb923c",
  shield:     "#3b82f6",
  // The solid shield badge in the stat bar: dark enough for a white mark on it.
  shieldBadge: "#2563eb",
};

// The three Neural Clock windows. One place, so the Dashboard hint line and the
// Settings clock rows can't drift apart.
export const WINDOW_COLORS = {
  redZone:    "#ff3b3b",
  peak:       "#f5c518",
  hyperfocus: "#a855f7",
};

export const SKILL_COLORS = {
  "RESOLVE":     "#f87171",
  "LOGIC FLOW":  "#818cf8",
  "CREATIVITY":  "#f472b6",
  "DISCIPLINE":  "#fb923c",
  "VITALITY":    "#4ade80",
  "MOMENTUM":    "#22d3ee",
  "NUTRITION":   "#34d399",
  "LOGISTICS":   "#60a5fa",
  "PRESENCE":    "#a78bfa",
  "RECOVERY":    "#facc15",
  "LEARNING":    "#e879f9",
  "ENVIRONMENT": "#94a3b8",
};
