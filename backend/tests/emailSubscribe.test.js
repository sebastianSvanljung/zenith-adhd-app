const { isValidEmailFormat } = require("../lib/validation.js");

describe("isValidEmailFormat", () => {
  it("accepts a normal email", () => {
    expect(isValidEmailFormat("golfer@example.com")).toBe(true);
  });

  it("rejects a missing @", () => {
    expect(isValidEmailFormat("golferexample.com")).toBe(false);
  });

  it("rejects a missing domain dot", () => {
    expect(isValidEmailFormat("golfer@examplecom")).toBe(false);
  });

  it("rejects spaces", () => {
    expect(isValidEmailFormat("golfer @example.com")).toBe(false);
  });

  it("rejects anything longer than 320 characters", () => {
    expect(isValidEmailFormat(`${"a".repeat(315)}@a.com`)).toBe(false);
  });

  it("rejects non-string input", () => {
    expect(isValidEmailFormat(12345)).toBe(false);
    expect(isValidEmailFormat(null)).toBe(false);
    expect(isValidEmailFormat(undefined)).toBe(false);
  });
});
