const { skillCardLook, READY_LEVEL } = require("../../zenith-mobile/src/utils/skillCardLook.js");
const { PRESTIGE_CREDIT_REWARD } = require("../../zenith-mobile/src/utils/prestigeReward.js");
const { CREDIT_BY_RARITY } = require("../LootData.js");

const COLOR    = "#4ade80";
const FALLBACK = "#22d3ee";
const NEUTRAL  = "rgba(255,255,255,0.07)";

function look(skill, extra = {}) {
  return skillCardLook({ skill, skillColor: COLOR, fallbackColor: FALLBACK, ...extra });
}

describe("the prestige reward the app mirrors", () => {
  it("matches what the server pays for a prestige", () => {
    expect(PRESTIGE_CREDIT_REWARD).toBe(CREDIT_BY_RARITY.Mythic);
  });
});

describe("skillCardLook, a skill that is ready to prestige", () => {
  it("is ready at level 99 and not at 98", () => {
    expect(READY_LEVEL).toBe(99);
    expect(look({ current_level: 99 }).isReady).toBe(true);
    expect(look({ current_level: 98 }).isReady).toBe(false);
  });

  it("gets a border in the skill's own color, thicker than the neutral one", () => {
    const ready  = look({ current_level: 99 });
    const normal = look({ current_level: 40 });

    expect(ready.borderColor).toBe(COLOR);
    expect(ready.borderWidth).toBe(1.5);
    expect(normal.borderWidth).toBe(1);
    expect(normal.borderColor).not.toBe(COLOR);
  });

  it("keeps the ready border on a skill that was prestiged before", () => {
    expect(look({ current_level: 99, prestige_level: 1 }).borderColor).toBe(COLOR);
  });
});

describe("skillCardLook, a prestiged skill", () => {
  it("knows its prestige count, and a fresh skill is not prestiged", () => {
    const prestiged = look({ current_level: 1, current_xp: 0, prestige_level: 2 });
    const fresh     = look({ current_level: 1, current_xp: 0, prestige_level: 0 });

    expect(prestiged.isPrestiged).toBe(true);
    expect(prestiged.prestigeLevel).toBe(2);
    expect(fresh.isPrestiged).toBe(false);
  });

  it("keeps the neutral border and reports no boost, whatever the server still sends", () => {
    const until  = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
    const result = look({ current_level: 1, prestige_level: 1, prestige_boost_until: until });

    expect(result.borderColor).toBe(NEUTRAL);
    expect(result).not.toHaveProperty("boostEndsAt");
  });
});
