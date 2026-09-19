// Loot presentation shared by the reward screen's drop reveal and the
// achievements list — one place, so the same rarity is the same color and
// shape everywhere in the app.

// The ladder escalates in one direction (green → blue → purple → gold → pink)
// rather than zigzagging, so Mythic reads as its own distinct peak instead of
// a slightly-different Epic.
export const RARITY_COLORS = {
  mythic:    "#f472b6",
  legendary: "#fbbf24",
  epic:      "#a855f7",
  rare:      "#60a5fa",
  uncommon:  "#4ade80",
  common:    "rgba(255,255,255,0.55)",
  junk:      "rgba(120,120,120,0.6)",
};

// A distinct shape per rarity, not just a color — the rarity signal shouldn't
// live in hue alone, since that leaves colorblind players with no way to tell
// Rare from Legendary from Mythic. Ionicons names.
export const RARITY_EMBLEMS = {
  mythic:    "sparkles",
  legendary: "star",
  epic:      "flash",
  rare:      "diamond",
  uncommon:  "ellipse",
  common:    "ellipse-outline",
  junk:      "cube-outline",
};

// The server sends rarities capitalized ("Epic"); the maps above are lowercase.
export function rarityKeyOf(drop) {
  return drop?.rarity?.toLowerCase() ?? "common";
}
