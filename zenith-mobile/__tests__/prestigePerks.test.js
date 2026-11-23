import { toRoman } from "../src/utils/toRoman";
import { prestigePerks } from "../src/utils/prestigePerks";

describe("toRoman", () => {
  it.each([[1, "I"], [2, "II"], [4, "IV"], [9, "IX"], [14, "XIV"], [40, "XL"], [99, "XCIX"], [1994, "MCMXCIV"]])("writes %i as %s", (number, expected) => {
    expect(toRoman(number)).toBe(expected);
  });
});

describe("prestigePerks, the first prestige of a skill", () => {
  const perks = prestigePerks({ skillName: "VITALITY", prestigeLevelBefore: 0, hasEverPrestiged: false });

  it("names the numeral that will be earned", () => {
    expect(perks.numeral).toBe("I");
    expect(perks.isFirstForSkill).toBe(true);
  });

  it("lists Double XP, the bonus, Red Zone immunity, the credits and Second Ascent, in that order", () => {
    expect(perks.rows.map(row => row.key)).toEqual(["double", "bonus", "immunity", "credits", "achievement"]);
  });

  it("names the skill in title case on every perk that belongs to it", () => {
    expect(perks.rows[0].line).toBe("Double Vitality XP");
    expect(perks.rows[1].line).toBe("+10% Vitality XP");
  });

  it("says the immunity is for that skill only, with the hours", () => {
    const immunity = perks.rows.find(row => row.key === "immunity");

    expect(immunity.detail).toBe("Vitality only. The 12 AM to 5 AM penalty never halves its XP");
  });

  it("shows the credits as the server pays them", () => {
    expect(perks.rows.find(row => row.key === "credits").line).toBe("3,500 credits");
  });
});

describe("prestigePerks, a later prestige", () => {
  const perks = prestigePerks({ skillName: "Learning", prestigeLevelBefore: 1, hasEverPrestiged: true });

  it("is numeral II and has no immunity row, since it was given the first time", () => {
    expect(perks.numeral).toBe("II");
    expect(perks.rows.map(row => row.key)).toEqual(["double", "bonus", "credits"]);
  });

  it("says the bonus rises, with the real numbers", () => {
    expect(perks.rows[1]).toMatchObject({ line: "Your Learning bonus rises", detail: "from +10% to +20%" });
  });

  it("works for a tenth prestige", () => {
    const tenth = prestigePerks({ skillName: "Logic Flow", prestigeLevelBefore: 9 });

    expect(tenth.numeral).toBe("X");
    expect(tenth.rows[1].detail).toBe("from +90% to +100%");
  });
});

describe("prestigePerks, Second Ascent", () => {
  it("is offered only when no skill has ever been prestiged", () => {
    const first = prestigePerks({ skillName: "Vitality", prestigeLevelBefore: 0, hasEverPrestiged: false });
    const another = prestigePerks({ skillName: "Learning", prestigeLevelBefore: 0, hasEverPrestiged: true });

    expect(first.rows.some(row => row.key === "achievement")).toBe(true);
    expect(another.rows.some(row => row.key === "achievement")).toBe(false);
  });

  it("is still a first prestige for the second skill, so it gets its own immunity", () => {
    const another = prestigePerks({ skillName: "Learning", prestigeLevelBefore: 0, hasEverPrestiged: true });

    expect(another.rows.some(row => row.key === "immunity")).toBe(true);
  });
});

describe("prestigePerks, the spoken line", () => {
  it("states the whole deal in one go and uses no emoji or em dash", () => {
    const { announcement } = prestigePerks({ skillName: "Vitality", prestigeLevelBefore: 0, hasEverPrestiged: false });

    expect(announcement).toContain("Prestige I. Vitality. Back to level 1. Everything you earned stays.");
    expect(announcement).toContain("Red Zone immunity");
    expect(announcement).not.toMatch(/[—\u{1F300}-\u{1FAFF}]/u);
  });
});
