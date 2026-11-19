import { ACHIEVEMENT_GLYPHS, glyphFor, decorationFor, colorFor } from "../src/constants/achievementLook";
import { WINDOW_COLORS } from "../src/constants/colors";

const { ACHIEVEMENTS } = require("../../backend/achievements.js");
const IONICONS = require("@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json");

describe("glyphs", () => {
  it("gives every achievement the server defines its own glyph", () => {
    const missing = ACHIEVEMENTS.filter(award => !ACHIEVEMENT_GLYPHS[award.key]).map(award => award.key);

    expect(missing).toEqual([]);
  });

  it("never uses the same glyph for two achievements", () => {
    const glyphs = ACHIEVEMENTS.map(award => ACHIEVEMENT_GLYPHS[award.key]);

    expect(new Set(glyphs).size).toBe(glyphs.length);
  });

  it("only names icons that exist in Ionicons", () => {
    const unknown = Object.values(ACHIEVEMENT_GLYPHS).filter(name => !(name in IONICONS));

    expect(unknown).toEqual([]);
  });

  it("has no glyph for an award the server no longer defines", () => {
    const serverKeys = new Set(ACHIEVEMENTS.map(award => award.key));

    expect(Object.keys(ACHIEVEMENT_GLYPHS).filter(key => !serverKeys.has(key))).toEqual([]);
  });

  it("falls back to the category icon for an award the app does not know yet", () => {
    expect(glyphFor("streak_365", "Streaks")).toBe("flame");
  });

  it("falls back to a ribbon when the category is unknown too", () => {
    expect(glyphFor("brand_new", "Brand new")).toBe("ribbon");
  });
});

describe("colour", () => {
  it("dresses Peak awards in the Peak window colour and Hyperfocus awards in theirs", () => {
    expect(colorFor("peak_10", "#22d3ee")).toBe(WINDOW_COLORS.peak);
    expect(colorFor("peak_50", "#22d3ee")).toBe(WINDOW_COLORS.peak);
    expect(colorFor("hyper_10", "#22d3ee")).toBe(WINDOW_COLORS.hyperfocus);
    expect(colorFor("hyper_50", "#22d3ee")).toBe(WINDOW_COLORS.hyperfocus);
  });

  it("leaves every other award in the theme colour", () => {
    const rhythmKeys = new Set(["peak_10", "peak_50", "hyper_10", "hyper_50"]);
    const others = ACHIEVEMENTS.filter(award => !rhythmKeys.has(award.key));

    expect(others.length).toBeGreaterThan(0);
    for (const award of others) expect(colorFor(award.key, "#f72585")).toBe("#f72585");
  });

  it("only colours awards the server really defines", () => {
    const serverKeys = new Set(ACHIEVEMENTS.map(award => award.key));

    for (const key of ["peak_10", "peak_50", "hyper_10", "hyper_50"]) expect(serverKeys.has(key)).toBe(true);
  });
});

describe("rarity decoration", () => {
  it("adds more with each rarity and never takes something away", () => {
    const steps = ["Uncommon", "Rare", "Epic", "Legendary", "Mythic"].map(decorationFor);

    for (let index = 1; index < steps.length; index += 1) {
      expect(steps[index].ticks).toBeGreaterThanOrEqual(steps[index - 1].ticks);
      expect(Number(steps[index].innerRing)).toBeGreaterThanOrEqual(Number(steps[index - 1].innerRing));
      expect(Number(steps[index].halo)).toBeGreaterThanOrEqual(Number(steps[index - 1].halo));
    }
  });

  it("gives each rarity its first new element", () => {
    expect(decorationFor("Uncommon")).toEqual({ innerRing: false, ticks: 0, halo: false });
    expect(decorationFor("Rare").innerRing).toBe(true);
    expect(decorationFor("Epic").ticks).toBe(12);
    expect(decorationFor("Legendary").halo).toBe(true);
    expect(decorationFor("Mythic").ticks).toBe(24);
  });

  it("keeps the plainest awards plain", () => {
    expect(decorationFor(null)).toEqual({ innerRing: false, ticks: 0, halo: false });
    expect(decorationFor(undefined)).toEqual(decorationFor(null));
    expect(decorationFor("not a rarity")).toEqual(decorationFor(null));
  });

  it("reads the rarity whatever its capitalisation", () => {
    expect(decorationFor("mythic")).toEqual(decorationFor("Mythic"));
  });
});
