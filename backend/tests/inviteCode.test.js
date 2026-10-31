const { generateInviteCode } = require("../lib/inviteCode.js");

describe("generateInviteCode", () => {
  it("returns a 6-character code", () => {
    expect(generateInviteCode()).toHaveLength(6);
  });

  it("only uses uppercase letters and digits from the safe character set", () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^[A-Z0-9]+$/);
  });

  it("excludes the characters that are easy to misread (0, O, 1, I, L)", () => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const code = generateInviteCode();
      expect(code).not.toMatch(/[01ILO]/);
    }
  });

  it("produces different codes across calls", () => {
    const codes = new Set();
    for (let attempt = 0; attempt < 20; attempt++) {
      codes.add(generateInviteCode());
    }
    expect(codes.size).toBeGreaterThan(1);
  });
});
