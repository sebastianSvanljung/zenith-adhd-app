// Mirrors zenith-mobile/src/components/DailyChallenge.js — same array, same
// day-selection formula. Keep both files in sync if the challenge list ever changes.
//
// Which challenge is "today's" depends on the player's own calendar day (see
// lib/localDay.js), so the server and the app agree with each other and with the
// player's midnight. The server also sends the index it picked, so the app can just
// use it instead of working it out again.
const CHALLENGES = [
  { text: "Complete 3 sessions today", target: 3,  metric: "sessions" },
  { text: "Log 60 minutes of focus",   target: 60, metric: "minutes"  },
  { text: "Log 30 minutes of focus",   target: 30, metric: "minutes"  },
  { text: "Train 3 different skills",  target: 3,  metric: "skills"   },
  { text: "Complete 5 sessions today", target: 5,  metric: "sessions" },
  { text: "Log 90 minutes of focus",   target: 90, metric: "minutes"  },
  { text: "Log 60 minutes of focus",   target: 60, metric: "minutes"  },
];

// How many days into the year a calendar date is (January 1 is 1). Worked out from the
// date's own year, month and day, so the time of day and daylight saving can't move it.
function dayOfYear(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return Math.floor((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86_400_000);
}

function challengeIndexFor(dateString) {
  return dayOfYear(dateString) % CHALLENGES.length;
}

// localDate is the player's own "YYYY-MM-DD". Without one it is today in UTC, which
// is what this used to be for everyone.
function getTodayChallenge(localDate = new Date().toISOString().slice(0, 10)) {
  return CHALLENGES[challengeIndexFor(localDate)];
}

module.exports = { CHALLENGES, dayOfYear, challengeIndexFor, getTodayChallenge };
