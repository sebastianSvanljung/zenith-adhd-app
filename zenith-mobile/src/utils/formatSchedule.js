// Time formatting shared by the Focus Together screens, so "Today 4:35 PM" reads
// the same when you pick a time and when you see it in your upcoming list.

/** @param {Date | number} dateOrMs */
export function formatClockTime(dateOrMs) {
  return new Date(dateOrMs).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// "Today 4:35 PM", "Tomorrow 9:00 AM", or "Sep 21 4:35 PM".
/** @param {string | number | Date} when */
export function formatScheduledTime(when) {
  const date = new Date(when);
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const time = formatClockTime(date);

  if (date.toDateString() === now.toDateString()) return `Today ${time}`;
  if (date.toDateString() === tomorrow.toDateString()) return `Tomorrow ${time}`;
  return `${date.toLocaleDateString([], { month: "short", day: "numeric" })} ${time}`;
}
