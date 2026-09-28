const { formatDuration } = require("../../zenith-mobile/src/utils/formatDuration.js");

describe("formatDuration", () => {
  it("writes under an hour as minutes", () => {
    expect(formatDuration(5)).toBe("5m");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(59)).toBe("59m");
  });

  it("writes whole hours without a minutes part", () => {
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(180)).toBe("3h");
  });

  it("writes hours and minutes together", () => {
    expect(formatDuration(85)).toBe("1h 25m");
    expect(formatDuration(198)).toBe("3h 18m");
  });

  it("rounds a fractional minute instead of showing decimals", () => {
    expect(formatDuration(84.6)).toBe("1h 25m");
    expect(formatDuration(59.6)).toBe("1h");
  });

  it("reads zero, negative and missing values as 0m", () => {
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(-10)).toBe("0m");
    expect(formatDuration(null)).toBe("0m");
    expect(formatDuration(undefined)).toBe("0m");
    expect(formatDuration("abc")).toBe("0m");
  });

  it("accepts minutes sent as a string, as the database driver can", () => {
    expect(formatDuration("85")).toBe("1h 25m");
  });
});
