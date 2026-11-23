const { skillCardLook, boostEndLabel, READY_LEVEL } = require("../../zenith-mobile/src/utils/skillCardLook.js");
const { PRESTIGE_CREDIT_REWARD } = require("../../zenith-mobile/src/utils/prestigeReward.js");
const { CREDIT_BY_RARITY } = require("../LootData.js");

const COLOR    = "#4ade80";
const FALLBACK = "#22d3ee";
const NOW      = new Date(2026, 10, 22, 12, 0, 0).getTime();

function look(skill, extra = {}) {
  return skillCardLook({ skill, skillColor: COLOR, fallbackColor: FALLBACK, nowMs: NOW, ...extra });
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
});

describe("skillCardLook, a prestiged skill", () => {
  it("keeps its wash even back at level 1, because it earned it", () => {
    const prestiged = look({ current_level: 1, current_xp: 0, prestige_level: 2 });
    const fresh     = look({ current_level: 1, current_xp: 0, prestige_level: 0 });

    expect(prestiged.isPrestiged).toBe(true);
    expect(prestiged.prestigeLevel).toBe(2);
    expect(prestiged.backgroundColor).toBe(COLOR + "14");
    expect(fresh.isPrestiged).toBe(false);
    expect(fresh.backgroundColor).toBe("rgba(0,0,0,0.22)");
  });

  it("has a boost while Double XP is running, and a 66 percent border", () => {
    const until  = new Date(NOW + 3 * 60 * 60 * 1000).toISOString();
    const result = look({ current_level: 1, prestige_level: 1, prestige_boost_until: until });

    expect(result.boostEndsAt).toBe(Date.parse(until));
    expect(result.borderColor).toBe(COLOR + "a8");
  });

  it("has no boost once it has ended", () => {
    const until  = new Date(NOW - 1000).toISOString();
    const result = look({ current_level: 1, prestige_level: 1, prestige_boost_until: until });

    expect(result.boostEndsAt).toBeNull();
    expect(result.borderColor).toBe("rgba(255,255,255,0.07)");
  });

  it("has no boost when there never was one, or the value is not a date", () => {
    expect(look({ current_level: 1 }).boostEndsAt).toBeNull();
    expect(look({ current_level: 1, prestige_boost_until: "not a date" }).boostEndsAt).toBeNull();
  });

  it("lets the ready border win over the boost border", () => {
    const until  = new Date(NOW + 1000).toISOString();
    const result = look({ current_level: 99, prestige_level: 1, prestige_boost_until: until });

    expect(result.borderColor).toBe(COLOR);
  });
});

describe("boostEndLabel", () => {
  it("names the time when the boost ends today", () => {
    expect(boostEndLabel(new Date(2026, 10, 22, 14, 20).getTime(), NOW)).toBe("until 14:20");
  });

  it("says tomorrow when the boost runs past midnight", () => {
    expect(boostEndLabel(new Date(2026, 10, 23, 9, 10).getTime(), NOW)).toBe("until tomorrow 09:10");
  });

  it("pads single-digit hours and minutes", () => {
    expect(boostEndLabel(new Date(2026, 10, 22, 13, 5).getTime(), NOW)).toBe("until 13:05");
  });
});
