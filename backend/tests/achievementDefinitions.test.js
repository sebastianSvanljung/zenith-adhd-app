const { ACHIEVEMENTS } = require("../achievements.js");

describe("achievement definitions", () => {
  it("gives every achievement a how-to-earn instruction", () => {
    const missing = ACHIEVEMENTS.filter(award => !award.howToEarn || !award.howToEarn.trim()).map(award => award.key);

    expect(missing).toEqual([]);
  });

  it("writes the instruction as something to do, not as what was done", () => {
    for (const award of ACHIEVEMENTS) {
      expect(award.howToEarn).not.toBe(award.description);
      expect(award.howToEarn).not.toMatch(/^(Completed|Reached|Focused|Took|Unlocked|Prestiged|Topped|Won)\b/);
    }
  });

  it("never gives two achievements the same title, key or instruction", () => {
    for (const field of ["key", "title", "howToEarn"]) {
      const values = ACHIEVEMENTS.map(award => award[field]);
      expect(new Set(values).size).toBe(values.length);
    }
  });
});
