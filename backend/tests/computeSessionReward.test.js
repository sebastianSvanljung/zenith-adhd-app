const { computeSessionReward } = require("../lib/economy.js");

// A 5 minute session with a 250 stake, in standard hours, on a level 4 skill:
// stake XP 250 x 1.5 = 375, skill XP 5 x 50 x 1.2 = 300.
const session = {
  stakeAmount:       250,
  durationMinutes:   5,
  creditableMinutes: 5,
  lockedNeuralMult:  1,
};
const level4 = { level: 4, prestigeLevel: 0 };

describe("computeSessionReward", () => {
  it("adds the stake XP and the skill XP", () => {
    const reward = computeSessionReward({ ...session, skill: level4 });

    expect(reward).toEqual({
      stakeXp: 375, skillXp: 300, totalXp: 675, sessionCredits: 25, appliedNeuralMult: 1,
    });
  });

  it("pays only the stake XP when the task has no skill", () => {
    const reward = computeSessionReward({ ...session, skill: null });

    expect(reward.totalXp).toBe(375);
    expect(reward.skillXp).toBe(0);
    expect(reward.appliedNeuralMult).toBeNull();
  });

  it("does not take a plan as an input, so every plan is paid the same", () => {
    const withTier = computeSessionReward({ ...session, skill: level4, accountTier: 2, role: "ELITE" });
    const without  = computeSessionReward({ ...session, skill: level4 });

    expect(withTier).toEqual(without);
  });

  it("scales stake XP and credits with how much of the session was credited", () => {
    const half = computeSessionReward({ ...session, creditableMinutes: 2.5, skill: null });

    expect(half.stakeXp).toBe(187);
    expect(half.sessionCredits).toBe(12);
  });

  it("adds 10 percent of skill XP for each prestige", () => {
    const prestiged = computeSessionReward({ ...session, skill: { ...level4, prestigeLevel: 2 } });

    expect(prestiged.skillXp).toBe(360);
  });

  it("uses the Neural Clock multiplier locked when the session started", () => {
    const peak = computeSessionReward({ ...session, lockedNeuralMult: 1.25, skill: level4 });
    const redzone = computeSessionReward({ ...session, lockedNeuralMult: 0.5, skill: level4 });

    expect(peak.skillXp).toBe(375);
    expect(redzone.skillXp).toBe(150);
  });

  it("does not let a REDZONE session penalise a prestiged skill", () => {
    const prestiged = computeSessionReward({
      ...session, lockedNeuralMult: 0.5, skill: { ...level4, prestigeLevel: 1 },
    });

    // 300 x 1.1 prestige, neural floored to 1
    expect(prestiged.appliedNeuralMult).toBe(1);
    expect(prestiged.skillXp).toBe(330);
  });
});
