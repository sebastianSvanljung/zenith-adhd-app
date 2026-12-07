import { activityWeeks, monthLabels } from "../src/utils/activityGrid";

// `count` days ending on `lastDate`, oldest first, the way the server sends them.
function daysEnding(lastDate, count) {
  return Array.from({ length: count }, (unused, index) => {
    const date = new Date(`${lastDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (count - 1 - index));
    return { date: date.toISOString(), focus_minutes: index };
  });
}

describe("activityWeeks", () => {
  it("puts today in its own weekday column and leaves the rest of the week as future", () => {
    // 10 December 2026 is a Thursday.
    const lastWeek = activityWeeks(daysEnding("2026-12-10", 30)).pop();

    expect(lastWeek.map(cell => cell.kind)).toEqual(["day", "day", "day", "today", "future", "future", "future"]);
    expect(lastWeek[3].date).toBe("2026-12-10");
  });

  it("keeps every day once, in whole weeks", () => {
    const weeks = activityWeeks(daysEnding("2026-12-10", 90));

    expect(weeks.every(week => week.length === 7)).toBe(true);
    expect(weeks.flat().filter(cell => cell.date)).toHaveLength(90);
  });

  it("gives nothing for an empty list", () => {
    expect(activityWeeks([])).toEqual([]);
  });
});

describe("monthLabels", () => {
  it("names each month once, where it first shows", () => {
    const labels = monthLabels(activityWeeks(daysEnding("2026-12-10", 90)));

    expect(labels.filter(Boolean)).toEqual(["Sep", "Oct", "Nov", "Dec"]);
  });

  it("drops a first month too short to have room for its name", () => {
    // Starts on Wednesday 30 September, so September only gets one column.
    const labels = monthLabels(activityWeeks(daysEnding("2026-12-10", 72)));

    expect(labels.filter(Boolean)).toEqual(["Oct", "Nov", "Dec"]);
  });
});
