const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// 0 is Monday. Read as UTC so the phone's own timezone can't move the date a day.
function weekdayOf(date) {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/**
 * Lays the server's list of days (oldest first, ending today) out as Monday-to-Sunday weeks.
 * Cells before the first day are "outside"; cells after today are "future".
 * @param {{ date: string, focus_minutes: number }[]} heatmap
 */
export function activityWeeks(heatmap) {
  if (!heatmap?.length) return [];

  const days = heatmap.map((day, index) => ({
    kind:    index === heatmap.length - 1 ? "today" : "day",
    date:    day.date.slice(0, 10),
    minutes: day.focus_minutes,
  }));
  const cells = [
    ...Array.from({ length: weekdayOf(days[0].date) }, () => ({ kind: "outside" })),
    ...days,
  ];
  while (cells.length % 7 !== 0) cells.push({ kind: "future" });

  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

/** One entry per week: the month's short name on the week where that month first shows, else null. */
export function monthLabels(weeks) {
  let previousMonth = null;
  const labels = weeks.map(week => {
    const lastDay = week.filter(cell => cell.date).pop();
    if (!lastDay) return null;
    const month = Number(lastDay.date.slice(5, 7));
    if (month === previousMonth) return null;
    previousMonth = month;
    return MONTH_NAMES[month - 1];
  });
  // A first month with only a column or two would print on top of the next one.
  if (labels[1] || labels[2]) labels[0] = null;
  return labels;
}
