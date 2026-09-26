const client = require("../../zenith-mobile/src/utils/localDay.js");

// The server picks the day's challenge with the same formula (backend/lib/dailyChallenge.js)
// and its tests pin the same values below (backend/tests/dailyChallengeLocalDate.test.js),
// so if either side drifts, its own suite fails.
const CHALLENGE_COUNT = 7;

describe("deviceLocalDate", () => {
  it("is the phone's own calendar date, not the UTC one", () => {
    // Built from local parts, so this is 00:30 on the 27th on the phone whatever its timezone.
    const justAfterLocalMidnight = new Date(2026, 8, 27, 0, 30);

    expect(client.deviceLocalDate(justAfterLocalMidnight)).toBe("2026-09-27");
  });

  it("pads single-digit months and days", () => {
    expect(client.deviceLocalDate(new Date(2026, 0, 5, 12))).toBe("2026-01-05");
  });
});

describe("todayFor", () => {
  it("uses the date the server sent", () => {
    expect(client.todayFor({ local_today: "2026-09-26" }, new Date(2030, 0, 1))).toBe("2026-09-26");
  });

  it("falls back to the phone's date when the server sent none", () => {
    expect(client.todayFor({}, new Date(2026, 8, 27, 12))).toBe("2026-09-27");
    expect(client.todayFor(undefined, new Date(2026, 8, 27, 12))).toBe("2026-09-27");
  });
});

describe("dayOfYear and the challenge index", () => {
  it("counts every day of a normal year and a leap year in order", () => {
    for (const year of [2026, 2028]) {
      const daysInYear = year === 2028 ? 366 : 365;
      for (let dayNumber = 1; dayNumber <= daysInYear; dayNumber++) {
        const date = new Date(Date.UTC(year, 0, dayNumber)).toISOString().slice(0, 10);

        expect(client.dayOfYear(date)).toBe(dayNumber);
      }
    }
  });

  it("gives 26 September 2026 the same day number and challenge the server does", () => {
    expect(client.dayOfYear("2026-09-26")).toBe(269);
    expect(client.challengeIndexFor("2026-09-26", CHALLENGE_COUNT)).toBe(3);
    expect(client.challengeIndexFor("2026-09-27", CHALLENGE_COUNT)).toBe(4);
  });
});

describe("weekdayLetter", () => {
  it("names the days of one week, Saturday first", () => {
    const week = ["2026-09-26", "2026-09-27", "2026-09-28", "2026-09-29", "2026-09-30", "2026-10-01", "2026-10-02"];

    expect(week.map(client.weekdayLetter)).toEqual(["S", "S", "M", "T", "W", "T", "F"]);
  });

  it("reads a date the server sent as a full timestamp too", () => {
    expect(client.weekdayLetter("2026-09-28T00:00:00.000Z")).toBe("M");
  });
});
