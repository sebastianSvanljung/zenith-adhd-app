import { sealText, prestigeSceneFor } from "../src/utils/prestigeScene";

describe("sealText", () => {
  it.each([
    [1, "I", 52, 44],
    [2, "II", 52, 44],
    [38, "38", 52, 44],
    [100, "C", 52, 44],
    [3999, "3999", 52, 44],
  ])("shows prestige %i as %s", (level, text, regular, compact) => {
    expect(sealText(level, false)).toEqual({ text, fontSize: regular });
    expect(sealText(level, true)).toEqual({ text, fontSize: compact });
  });

  it("shrinks a longer numeral to fit the disc", () => {
    expect(sealText(8, false)).toEqual({ text: "VIII", fontSize: 36 });
    expect(sealText(18, true)).toEqual({ text: "XVIII", fontSize: 26 });
  });
});

describe("prestigeSceneFor", () => {
  it("says the later prestige's bonus rose, in words for a screen reader", () => {
    const scene = prestigeSceneFor({ skillName: "logic flow", prestigeLevel: 2, creditReward: 3500 });

    expect(scene.skill).toBe("Logic Flow");
    expect(scene.bonus).toEqual({ percent: "+20%", name: "Logic Flow XP", detail: "up from +10%" });
    expect(scene.immunity).toBeNull();
    expect(scene.announcement).toContain("Plus 20 percent Logic Flow XP, up from plus 10 percent");
  });

  it("names an achievement without a rarity plainly", () => {
    const scene = prestigeSceneFor({ skillName: "Vitality", achievements: [{ key: "sessions_1", title: "Ignition", category: "Sessions", lootRarity: null }] });

    expect(scene.achievement).toMatchObject({ title: "Ignition", detail: "Achievement unlocked", more: null });
  });
});
