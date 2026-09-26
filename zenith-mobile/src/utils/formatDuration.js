// One way to write a length of time, so History, Insights and Awards never show the
// same amount as "1.4h" in one place and "1h 25 min" in another.
//
// Plain function with no React imports, CommonJS, so the backend's Jest can test it
// (see backend/tests/formatDuration.test.js).

/**
 * Minutes as "45m", "3h" or "1h 25m". Whole minutes only; bad input reads as "0m".
 * @param {number | string | null | undefined} minutes
 * @returns {string}
 */
function formatDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(total / 60);
  const rest  = total % 60;

  if (hours === 0) return `${rest}m`;
  if (rest === 0)  return `${hours}h`;
  return `${hours}h ${rest}m`;
}

module.exports = { formatDuration };
