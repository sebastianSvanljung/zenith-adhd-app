const { STREAK_MILESTONES } = require("../lib/economy");

describe("STREAK_MILESTONES", () => {
  it("pays on the five days the app knows", () => {
    expect(Object.keys(STREAK_MILESTONES).map(Number)).toEqual([7, 14, 30, 60, 100]);
  });

  it("pays credits only: no guaranteed loot drop", () => {
    for (const milestone of Object.values(STREAK_MILESTONES)) {
      expect(milestone).not.toHaveProperty("lootRarity");
      expect(milestone.credits).toBeGreaterThan(0);
    }
  });

  it("pays more on each later milestone", () => {
    const credits = Object.values(STREAK_MILESTONES).map(milestone => milestone.credits);

    expect(credits).toEqual([...credits].sort((first, second) => first - second));
  });

  it("pays 150, 300, 500, 1000 and 2500 credits", () => {
    expect(Object.values(STREAK_MILESTONES).map(milestone => milestone.credits)).toEqual([150, 300, 500, 1000, 2500]);
  });

  it("gives the streak shield at 30 days, and only then", () => {
    const withShield = Object.entries(STREAK_MILESTONES).filter(([, milestone]) => milestone.shieldUnlock).map(([days]) => Number(days));

    expect(withShield).toEqual([30]);
  });
});
