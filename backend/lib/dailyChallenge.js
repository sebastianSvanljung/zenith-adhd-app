// Text/target/metric mirror zenith-mobile/src/components/DailyChallenge.js — same
// array shape, same day-selection formula. Keep both files in sync if the challenge
// list ever changes. `reward` is NOT duplicated on the mobile side — the server sends
// it down per-user (see routes/users.js's daily_challenge_reward), so the credit
// amount is never hand-kept in sync in two places on top of the text.
//
// Which challenge is "today's" depends on the player's own calendar day (see
// lib/localDay.js), so the server and the app agree with each other and with the
// player's midnight. The server also sends the index it picked, so the app can just
// use it instead of working it out again.
//
// Sessions tops out at 4 (not higher) — more than that in a single real day is not
// a realistic target for most players, so it was deliberately left off rather than
// priced. Reward scales with real difficulty, not flat: minutes challenges are priced
// off SESSION_CR_BY_DURATION at well under a real session's own credits/minute (so the
// bonus never out-earns just playing normally), sessions challenges carry a real
// premium over the equivalent minutes total (repeatedly restarting a session is its
// own distinct cost, not just elapsed time), and skills challenges pay the most per
// unit since training genuinely different skills is the hardest to pad.
const CHALLENGES = [
  { text: "Complete 2 sessions today",  target: 2,   metric: "sessions", reward: 60  },
  { text: "Complete 3 sessions today",  target: 3,   metric: "sessions", reward: 100 },
  { text: "Complete 4 sessions today",  target: 4,   metric: "sessions", reward: 150 },
  { text: "Log 15 minutes of focus",    target: 15,  metric: "minutes",  reward: 25  },
  { text: "Log 30 minutes of focus",    target: 30,  metric: "minutes",  reward: 50  },
  { text: "Log 45 minutes of focus",    target: 45,  metric: "minutes",  reward: 70  },
  { text: "Log 60 minutes of focus",    target: 60,  metric: "minutes",  reward: 90  },
  { text: "Log 90 minutes of focus",    target: 90,  metric: "minutes",  reward: 130 },
  { text: "Log 120 minutes of focus",   target: 120, metric: "minutes",  reward: 170 },
  { text: "Train 2 different skills",   target: 2,   metric: "skills",   reward: 70  },
  { text: "Train 3 different skills",   target: 3,   metric: "skills",   reward: 110 },
  { text: "Train 4 different skills",   target: 4,   metric: "skills",   reward: 160 },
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
