const { getNeuralMult, applyPrestigeImmunity, resolveSessionNeuralMult, skillProgressFraction, getLocalHour } = require("../lib/economy.js");

describe("getLocalHour", () => {
  const noonUtc = new Date("2026-06-15T12:00:00Z");

  it("is the hour on the player's own clock, not the server's", () => {
    expect(getLocalHour("UTC", noonUtc)).toBe(12);
    expect(getLocalHour("Europe/Helsinki", noonUtc)).toBe(15);
    expect(getLocalHour("America/Los_Angeles", noonUtc)).toBe(5);
  });

  it("follows daylight saving: Helsinki is UTC+2 in winter and UTC+3 in summer", () => {
    expect(getLocalHour("Europe/Helsinki", new Date("2026-01-15T12:00:00Z"))).toBe(14);
    expect(getLocalHour("Europe/Helsinki", new Date("2026-06-15T12:00:00Z"))).toBe(15);
  });

  it("reports the half hour after midnight as hour 0, never 24", () => {
    expect(getLocalHour("Europe/Helsinki", new Date("2026-06-15T21:30:00Z"))).toBe(0);
  });

  it("puts the same instant in different Neural Clock windows for different players", () => {
    const instant = new Date("2026-06-15T05:30:00Z");
    expect(getNeuralMult(getLocalHour("Europe/Helsinki", instant))).toBe(1.25);       // 08:30 there: Peak
    expect(getNeuralMult(getLocalHour("America/Los_Angeles", instant))).toBe(1.5);    // 22:30 there: Hyperfocus
    expect(getNeuralMult(getLocalHour("UTC", instant))).toBe(1.0);                    // 05:30 there: standard
  });

  it("falls back to UTC for a missing or invalid timezone instead of throwing", () => {
    expect(getLocalHour(undefined, noonUtc)).toBe(12);
    expect(getLocalHour(null, noonUtc)).toBe(12);
    expect(getLocalHour("Not/AZone", noonUtc)).toBe(12);
  });
});

describe("skillProgressFraction", () => {
  it("is the share of the level completed", () => {
    expect(skillProgressFraction(50, 200)).toBe(0.25);
  });

  it("is 0 at the start of a level and 1 when the level is exactly full", () => {
    expect(skillProgressFraction(0, 200)).toBe(0);
    expect(skillProgressFraction(200, 200)).toBe(1);
  });

  it("never goes above 1, as at the level cap where XP keeps piling up", () => {
    expect(skillProgressFraction(900, 200)).toBe(1);
  });

  it("never goes below 0", () => {
    expect(skillProgressFraction(-5, 200)).toBe(0);
  });

  it("returns 0 instead of dividing by zero", () => {
    expect(skillProgressFraction(10, 0)).toBe(0);
  });
});

describe("getNeuralMult with an explicit hour", () => {
  it.each([
    [0, 0.5], [4, 0.5], [5, 1.0], [7, 1.0], [8, 1.25], [10, 1.25], [11, 1.0], [21, 1.0], [22, 1.5], [23, 1.5],
  ])("hour %i gives %f", (hour, expected) => {
    expect(getNeuralMult(hour)).toBe(expected);
  });
});

describe("resolveSessionNeuralMult", () => {
  it("uses the multiplier locked in at the start, even when the clock is in another window now", () => {
    jest.spyOn(Date.prototype, "getHours").mockReturnValue(23); // hyperfocus at completion
    expect(resolveSessionNeuralMult("1.00", 0)).toBe(1.0);      // but the session started at standard
    jest.restoreAllMocks();
  });

  it("reads Postgres NUMERIC strings as numbers", () => {
    expect(resolveSessionNeuralMult("1.25", 0)).toBe(1.25);
  });

  it("falls back to the completion-time window for sessions with no stored multiplier", () => {
    jest.spyOn(Date.prototype, "getHours").mockReturnValue(9);
    expect(resolveSessionNeuralMult(null, 0)).toBe(1.25);
    jest.restoreAllMocks();
  });

  it("still lets prestige lift a locked REDZONE penalty to 1.0", () => {
    expect(resolveSessionNeuralMult("0.50", 1)).toBe(1.0);
  });

  it("keeps a locked REDZONE penalty for a never-prestiged skill", () => {
    expect(resolveSessionNeuralMult("0.50", 0)).toBe(0.5);
  });
});

describe("getNeuralMult", () => {
  it("returns 0.5 during REDZONE", () => {
    jest.spyOn(Date.prototype, "getHours").mockReturnValue(2);
    expect(getNeuralMult()).toBe(0.5);
    jest.restoreAllMocks();
  });

  it("returns 1.25 during Peak window", () => {
    jest.spyOn(Date.prototype, "getHours").mockReturnValue(9);
    expect(getNeuralMult()).toBe(1.25);
    jest.restoreAllMocks();
  });

  it("returns 1.5 during Hyperfocus window", () => {
    jest.spyOn(Date.prototype, "getHours").mockReturnValue(23);
    expect(getNeuralMult()).toBe(1.5);
    jest.restoreAllMocks();
  });

  it("returns 1.0 during normal hours", () => {
    jest.spyOn(Date.prototype, "getHours").mockReturnValue(14);
    expect(getNeuralMult()).toBe(1.0);
    jest.restoreAllMocks();
  });
});

describe("applyPrestigeImmunity", () => {
  it("floors REDZONE's 0.5 penalty to 1.0 for a prestiged skill", () => {
    expect(applyPrestigeImmunity(0.5, 1)).toBe(1.0);
  });

  it("stays immune at higher prestige levels too", () => {
    expect(applyPrestigeImmunity(0.5, 3)).toBe(1.0);
  });

  it("does NOT floor the REDZONE penalty for a never-prestiged skill", () => {
    expect(applyPrestigeImmunity(0.5, 0)).toBe(0.5);
  });

  it("does not cap the Peak bonus for a prestiged skill", () => {
    expect(applyPrestigeImmunity(1.25, 1)).toBe(1.25);
  });

  it("does not cap the Hyperfocus bonus for a prestiged skill", () => {
    expect(applyPrestigeImmunity(1.5, 1)).toBe(1.5);
  });

  it("leaves the standard 1.0 multiplier unchanged regardless of prestige", () => {
    expect(applyPrestigeImmunity(1.0, 2)).toBe(1.0);
  });
});