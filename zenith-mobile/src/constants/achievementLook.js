import { WINDOW_COLORS } from "./colors";

// Awards tied to a Neural Clock window wear that window's colour, the same one the
// Dashboard hint line and the Settings clock rows use. Everything else wears the theme's.
const ACHIEVEMENT_COLORS = {
  peak_10:  WINDOW_COLORS.peak,
  peak_50:  WINDOW_COLORS.peak,
  hyper_10: WINDOW_COLORS.hyperfocus,
  hyper_50: WINDOW_COLORS.hyperfocus,
};

export function colorFor(achievementKey, themeColor) {
  return ACHIEVEMENT_COLORS[achievementKey] ?? themeColor;
}

// Ionicons names. One glyph per award so no two medallions look alike; the category
// icon is only the fallback for an award added on the server before the app knows it.
export const ACHIEVEMENT_GLYPHS = {
  sessions_1:           "rocket",
  sessions_10:          "repeat",
  sessions_50:          "locate",
  sessions_100:         "shield",
  sessions_500:         "barbell",
  minutes_60:           "headset",
  minutes_600:          "eye",
  minutes_3000:         "water",
  minutes_6000:         "hourglass",
  streak_7:             "thermometer",
  streak_14:            "flame",
  streak_30:            "bonfire",
  streak_60:            "flash",
  streak_100:           "infinite",
  skill_25:             "construct",
  skill_50:             "musical-note",
  skill_99:             "speedometer",
  skills_all_10:        "apps",
  prestige_1:           "arrow-up-circle",
  peak_10:              "sunny",
  peak_50:              "partly-sunny",
  hyper_10:             "moon",
  hyper_50:             "bulb",
  themes_1:             "brush",
  themes_5:             "color-palette",
  themes_all:           "color-filter",
  leaderboard_win_1:    "trophy",
  leaderboard_win_10:   "ribbon",
  leaderboard_streak_3: "medal",
  leaderboard_perfect:  "diamond",
};

const CATEGORY_GLYPHS = {
  Sessions:    "flag",
  Focus:       "hourglass",
  Streaks:     "flame",
  Skills:      "trending-up",
  Rhythm:      "pulse",
  Collection:  "color-palette",
  Leaderboard: "trophy",
};

export function glyphFor(achievementKey, category) {
  return ACHIEVEMENT_GLYPHS[achievementKey] ?? CATEGORY_GLYPHS[category] ?? "ribbon";
}

// Rarity is spelled out in words on the tile; the medallion only gets richer with it.
// Each step adds to the one before: Rare an inner ring, Epic outer ticks, Legendary a
// halo, Mythic twice the ticks.
const DECORATION = {
  uncommon:  { innerRing: false, ticks: 0,  halo: false },
  rare:      { innerRing: true,  ticks: 0,  halo: false },
  epic:      { innerRing: true,  ticks: 12, halo: false },
  legendary: { innerRing: true,  ticks: 12, halo: true  },
  mythic:    { innerRing: true,  ticks: 24, halo: true  },
};
const PLAIN = { innerRing: false, ticks: 0, halo: false };

export function decorationFor(rarity) {
  return DECORATION[String(rarity ?? "").toLowerCase()] ?? PLAIN;
}
