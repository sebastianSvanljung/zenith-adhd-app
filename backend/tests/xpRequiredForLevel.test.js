const { xpRequiredForLevel } = require("../lib/economy.js");

describe("xpRequiredForLevel", () => {
  it("costs 100 XP to climb out of level 1", () => {
    expect(xpRequiredForLevel(1)).toBe(100);
  });

  // A skill stops at 99, so the last climb a player ever makes is the one out of 98.
  it("costs 153,448 XP for the last climb, from level 98 to 99", () => {
    expect(xpRequiredForLevel(98)).toBe(153448);
  });

  it("would cost 155,961 XP at level 99 itself, the curve's highest point", () => {
    expect(xpRequiredForLevel(99)).toBe(155961);
  });

  it("only ever gets more expensive as the level rises", () => {
    for (let level = 1; level < 99; level++) {
      expect(xpRequiredForLevel(level + 1)).toBeGreaterThan(xpRequiredForLevel(level));
    }
  });

  it("never costs less than 1, so a level can never be climbed for free", () => {
    expect(xpRequiredForLevel(0)).toBe(1);
  });

  it("returns a whole number of XP", () => {
    for (let level = 1; level <= 99; level++) {
      expect(Number.isInteger(xpRequiredForLevel(level))).toBe(true);
    }
  });
});
