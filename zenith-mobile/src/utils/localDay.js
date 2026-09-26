// What "today" is for the player, and how to read a calendar date without the phone's
// timezone getting in the way.
//
// The server works out the player's own date (from the timezone stored on their
// account, the same one the streak uses) and sends it as `local_today`. That is the
// answer to use. The phone's own date is only the fallback for a server that doesn't
// send one yet, and it is the phone's LOCAL date, never the UTC one that
// `new Date().toISOString()` gives, which is a different day for a few hours every day.
//
// Plain functions with no React imports, CommonJS, so the backend's Jest can test them
// (see backend/tests/localDay.test.js).

function pad(number) {
  return String(number).padStart(2, "0");
}

/** The phone's own calendar date as "YYYY-MM-DD". */
function deviceLocalDate(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The player's today: the server's answer if it sent one, otherwise the phone's date. */
function todayFor(user, now = new Date()) {
  return user?.local_today ?? deviceLocalDate(now);
}

// How many days into the year a calendar date is (January 1 is 1). Worked out from the
// date's own year, month and day, so the time of day and daylight saving can't move it.
// Must stay identical to dayOfYear in backend/lib/dailyChallenge.js.
function dayOfYear(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return Math.floor((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86_400_000);
}

/** Which of `count` daily challenges a date gets. The server sends this itself; this is the fallback. */
function challengeIndexFor(dateString, count) {
  return dayOfYear(dateString) % count;
}

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

/** The weekday letter for a "YYYY-MM-DD" date. Read as a plain calendar date, so it is the same in every timezone. */
function weekdayLetter(dateString) {
  const [year, month, day] = dateString.slice(0, 10).split("-").map(Number);
  return WEEKDAY_LETTERS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

module.exports = { deviceLocalDate, todayFor, dayOfYear, challengeIndexFor, weekdayLetter };
