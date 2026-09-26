const { estimatedXpLabel, estimatedSkillXp } = require("../../zenith-mobile/src/utils/estimatedXp.js");

describe("estimatedXpLabel", () => {
  it("shows the estimate the server sent", () => {
    expect(estimatedXpLabel({ estimated_xp: 675 })).toBe("+675 XP");
  });

  it("accepts a number sent as a string, as the database driver can", () => {
    expect(estimatedXpLabel({ estimated_xp: "1755" })).toBe("+1755 XP");
  });

  it("shows a real zero as zero", () => {
    expect(estimatedXpLabel({ estimated_xp: 0 })).toBe("+0 XP");
  });

  it("shows a dash, never the stake, when the server sent no estimate", () => {
    expect(estimatedXpLabel({ stake_amount: 250 })).toBe("—");
    expect(estimatedXpLabel({ estimated_xp: null, stake_amount: 250 })).toBe("—");
  });

  it("shows a dash for a value that is not a usable number", () => {
    expect(estimatedXpLabel({ estimated_xp: "abc" })).toBe("—");
    expect(estimatedXpLabel({ estimated_xp: -5 })).toBe("—");
  });

  it("shows a dash when there is no session at all", () => {
    expect(estimatedXpLabel(undefined)).toBe("—");
    expect(estimatedXpLabel(null)).toBe("—");
  });
});

describe("estimatedSkillXp", () => {
  it("returns the skill's own part of the estimate", () => {
    expect(estimatedSkillXp({ estimated_xp: 675, estimated_skill_xp: 300 })).toBe(300);
  });

  it("is 0 when the server sent none, so the skill bar shows no preview", () => {
    expect(estimatedSkillXp({ estimated_xp: 675 })).toBe(0);
    expect(estimatedSkillXp({ estimated_skill_xp: null })).toBe(0);
    expect(estimatedSkillXp(undefined)).toBe(0);
  });
});
