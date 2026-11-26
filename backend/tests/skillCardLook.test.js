const { skillCardLook, isUntrained, prestigeButtonColor } = require("../../zenith-mobile/src/utils/skillCardLook.js");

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
  it("marks a skill that has never been trained with a hollow tile", () => {
    const result = look({ current_level: 1, current_xp: 0, prestige_level: 0 });

    expect(result.isUntrained).toBe(true);
    expect(result.tile).toBe("hollow");
  });

  it("gives a level 1 skill that has XP a solid tile", () => {
    expect(look({ current_level: 1, current_xp: 40, prestige_level: 0 }).tile).toBe("solid");
  });

  it("gives a prestiged skill that is back at level 1 a solid tile", () => {
    const result = look({ current_level: 1, current_xp: 0, prestige_level: 2 });

    expect(result.isUntrained).toBe(false);
    expect(result.tile).toBe("solid");
  });

  it("treats an untrained skill as trained while a session is adding XP to it", () => {
    expect(look({ current_level: 1, current_xp: 0, prestige_level: 0 }, { previewXP: 12 }).tile).toBe("solid");
  });

  it("never fades anything", () => {
    expect(look({ current_level: 1, current_xp: 0 })).not.toHaveProperty("iconOpacity");
  });

  it("is ready at level 99", () => {
    expect(look({ current_level: 99 }).isReady).toBe(true);
    expect(look({ current_level: 98 }).isReady).toBe(false);
  });

  it("uses the fallback color when the skill has no color of its own", () => {
    const result = skillCardLook({
      skill: { current_level: 5, current_xp: 10 },
      skillColor: undefined,
      fallbackColor: FALLBACK,
    });

    expect(result.color).toBe(FALLBACK);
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
