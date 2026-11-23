const { COSMETICS_PRICES } = require("../lib/economy.js");
const { ACHIEVEMENTS } = require("../achievements.js");

describe("the themes for sale and the Full Spectrum achievement", () => {
  it("asks for exactly as many themes as can be bought", () => {
    const fullSpectrum = ACHIEVEMENTS.find(achievement => achievement.key === "themes_all");

    expect(fullSpectrum.threshold).toBe(Object.keys(COSMETICS_PRICES).length);
  });

  it("sells no theme the Shop does not show", () => {
    expect(Object.keys(COSMETICS_PRICES).sort()).toEqual([
      "amber", "arctic", "cobalt", "crimson", "ember", "jade", "nebula", "neon", "obsidian", "solar", "violet",
    ]);
  });
});
