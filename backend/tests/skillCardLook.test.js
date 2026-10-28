const { skillCardLook, isUntrained, TINT_FROM_LEVEL, prestigeButtonColor } = require("../../zenith-mobile/src/utils/skillCardLook.js");

const FALLBACK = "#22d3ee";
const RESOLVE  = "#f87171";

function look(skill, extra = {}) {
  return skillCardLook({ skill, skillColor: RESOLVE, fallbackColor: FALLBACK, ...extra });
}

describe("isUntrained", () => {
  it("is true for level 1 with no XP and no prestige", () => {
    expect(isUntrained({ current_level: 1, current_xp: 0, prestige_level: 0 })).toBe(true);
  });

  it("is false once the skill has earned any XP", () => {
    expect(isUntrained({ current_level: 1, current_xp: 40, prestige_level: 0 })).toBe(false);
  });

  it("is false for a prestiged skill that is back at level 1 with no XP", () => {
    expect(isUntrained({ current_level: 1, current_xp: 0, prestige_level: 2 })).toBe(false);
  });

  it("reads missing fields as a fresh level 1 skill", () => {
    expect(isUntrained({})).toBe(true);
  });
});

describe("skillCardLook", () => {
  it("dims a skill that has never been trained", () => {
    const result = look({ current_level: 1, current_xp: 0, prestige_level: 0 });

    expect(result.isDimmed).toBe(true);
    expect(result.iconOpacity).toBe(0.4);
  });

  it("does not dim a level 1 skill that has XP", () => {
    expect(look({ current_level: 1, current_xp: 40, prestige_level: 0 }).isDimmed).toBe(false);
  });

  it("does not dim a prestiged skill that is back at level 1", () => {
    const result = look({ current_level: 1, current_xp: 0, prestige_level: 2 });

    expect(result.isDimmed).toBe(false);
    expect(result.iconOpacity).toBe(1);
  });

  it("does not dim an untrained skill while a session is adding XP to it", () => {
    expect(look({ current_level: 1, current_xp: 0, prestige_level: 0 }, { previewXP: 12 }).isDimmed).toBe(false);
  });

  it("tints at the tint level but not one below it", () => {
    const below = look({ current_level: TINT_FROM_LEVEL - 1, current_xp: 10 });
    const at    = look({ current_level: TINT_FROM_LEVEL,     current_xp: 10 });

    expect(below.backgroundColor).toBe("rgba(0,0,0,0.22)");
    expect(at.backgroundColor).toBe(RESOLVE + "14");
  });

  it("uses the same neutral border for every level", () => {
    const low  = look({ current_level: 3,  current_xp: 10 });
    const high = look({ current_level: 60, current_xp: 10 });

    expect(low.borderColor).toBe(high.borderColor);
  });

  it("uses the fallback color when the skill has no color of its own", () => {
    const result = skillCardLook({
      skill: { current_level: 5, current_xp: 10 },
      skillColor: undefined,
      fallbackColor: FALLBACK,
    });

    expect(result.color).toBe(FALLBACK);
  });

  it("tints with the fallback color for an unknown skill at a high level", () => {
    const result = skillCardLook({
      skill: { current_level: 60, current_xp: 10 },
      skillColor: undefined,
      fallbackColor: FALLBACK,
    });

    expect(result.backgroundColor).toBe(FALLBACK + "14");
  });
});

describe("prestigeButtonColor", () => {
  it("uses the skill's own color when it doesn't collide with anything reserved", () => {
    expect(prestigeButtonColor("#818cf8", FALLBACK)).toBe("#818cf8"); // Logic Flow
    expect(prestigeButtonColor("#4ade80", FALLBACK)).toBe("#4ade80"); // Vitality
  });

  it("falls back for Resolve's red, which reads as this app's error color", () => {
    expect(prestigeButtonColor(RESOLVE, FALLBACK)).toBe(FALLBACK);
  });

  it("falls back for Recovery's gold-ish yellow, which reads as the ELITE tier color", () => {
    expect(prestigeButtonColor("#facc15", FALLBACK)).toBe(FALLBACK);
  });

  it("does not falsely catch Discipline's orange, the next-closest skill color", () => {
    expect(prestigeButtonColor("#fb923c", FALLBACK)).toBe("#fb923c");
  });
});
