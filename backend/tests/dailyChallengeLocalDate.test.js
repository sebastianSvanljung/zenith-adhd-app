const { CHALLENGES, dayOfYear, challengeIndexFor, getTodayChallenge } = require("../lib/dailyChallenge.js");

describe("dayOfYear", () => {
  it("counts January 1 as day 1", () => {
    expect(dayOfYear("2026-01-01")).toBe(1);
  });

  it("counts a date in the middle of the year", () => {
    // Jan 31 + Feb 28 + ... + Aug 31 = 243 days, then 26 more
    expect(dayOfYear("2026-09-26")).toBe(269);
  });

  it("counts December 31 as 365 in a normal year and 366 in a leap year", () => {
    expect(dayOfYear("2026-12-31")).toBe(365);
    expect(dayOfYear("2028-12-31")).toBe(366);
  });

  it("gives the same answer as the formula the server used for UTC players", () => {
    const oldFormula = (now) => Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 0)) / 86_400_000);

    for (const iso of ["2026-01-01T00:00:00Z", "2026-03-29T00:30:00Z", "2026-09-26T23:59:59Z", "2026-12-31T12:00:00Z"]) {
      expect(dayOfYear(iso.slice(0, 10))).toBe(oldFormula(new Date(iso)));
    }
  });
});

describe("the challenge for a player's own date", () => {
  it("rotates through the list one day at a time", () => {
    expect(challengeIndexFor("2026-09-26")).toBe(269 % CHALLENGES.length);
    expect(challengeIndexFor("2026-09-27")).toBe((269 + 1) % CHALLENGES.length);
  });

  it("is a different challenge for two dates a day apart, which is how the timezone bug showed", () => {
    // Late evening UTC on the 26th is already the 27th in Helsinki.
    expect(getTodayChallenge("2026-09-26")).not.toEqual(getTodayChallenge("2026-09-27"));
  });

  it("picks the same challenge for the same date", () => {
    // Day-of-year 269 % CHALLENGES.length (12) = 5.
    expect(getTodayChallenge("2026-09-26")).toBe(CHALLENGES[269 % CHALLENGES.length]);
  });

  it("falls back to today in UTC when no date is given", () => {
    const today = new Date().toISOString().slice(0, 10);

    expect(getTodayChallenge()).toBe(getTodayChallenge(today));
  });
});
