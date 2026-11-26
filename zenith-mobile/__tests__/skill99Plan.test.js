import { skill99PlanFor } from "../src/utils/skill99Plan";
import { PRESTIGE_CREDIT_REWARD } from "../src/utils/prestigeReward";

const CREDITS = `${PRESTIGE_CREDIT_REWARD.toLocaleString("en-US")} credits`;

describe("skill99PlanFor, first prestige of the skill", () => {
  const plan = skill99PlanFor({ skillName: "Vitality", prestigeLevelBefore: 0 });

  it("says the skill is mastered and offers the prestige", () => {
    expect(plan).toMatchObject({ eyebrow: "Mastered", title: "Vitality", canPrestige: true, rankLine: null });
    expect(plan.sub).toBe("Prestige sends it back to level 1. Everything else you earned stays");
  });

  it("names the bonus, the immunity and the credits", () => {
    expect(plan.perksLine).toBe(`+10% Vitality XP, Red Zone immunity and ${CREDITS}`);
  });

  it("reads the whole card out, with the percentage written in words", () => {
    expect(plan.announcement).toBe(
      `Mastered. Vitality, level 99. Prestige sends it back to level 1. Everything else you earned stays. Plus 10 percent Vitality XP, Red Zone immunity and ${CREDITS}.`,
    );
  });
});

describe("skill99PlanFor, a later prestige", () => {
  const plan = skill99PlanFor({ skillName: "Logic Flow", prestigeLevelBefore: 1 });

  it("says it is mastered again, keeping both words of the name capitalised", () => {
    expect(plan.eyebrow).toBe("Mastered again");
    expect(plan.title).toBe("Logic Flow");
  });

  it("shows how the bonus rises and promises no second immunity", () => {
    expect(plan.perksLine).toBe(`Logic Flow XP bonus +10% to +20%, and ${CREDITS}`);
    expect(plan.perksLine).not.toMatch(/immunity|Double/i);
  });

  it("speaks both percentages in words", () => {
    expect(plan.announcement).toContain("Logic Flow XP bonus plus 10 percent to plus 20 percent");
  });
});

describe("skill99PlanFor, what it leaves out", () => {
  it("adds the rank line only when the rank went up too", () => {
    const plan = skill99PlanFor({ skillName: "Vitality", prestigeLevelBefore: 0, rankLevel: 14 });

    expect(plan.rankLine).toBe("Rank level 14 as well");
    expect(plan.announcement).toContain("Rank level 14 as well.");
  });

  it("states no perks when the prestige count is unknown", () => {
    const plan = skill99PlanFor({ skillName: "Vitality", prestigeLevelBefore: null });

    expect(plan.perksLine).toBeNull();
    expect(plan.canPrestige).toBe(true);
  });

  it("offers no prestige for a skill with no name", () => {
    const plan = skill99PlanFor({ skillName: null, prestigeLevelBefore: null });

    expect(plan).toMatchObject({ title: "A skill", canPrestige: false, perksLine: null });
  });
});
