// What the Awards screen shows, worked out from the list the server sends.
//
// Plain functions with no React or app imports, on purpose: every branch can be
// tested with made-up awards. CommonJS for the same reason as utils/socialCard.js:
// the backend's Jest setup is the only test runner in the repo, and it can load this
// file as it is (see backend/tests/awardsView.test.js).
//
// An award, as the server sends it: { key, title, description, category, lootRarity,
// threshold, progress, unlocked_at }. `progress` counts toward `threshold`; a locked
// award with no progress yet has 0.

const { formatDuration } = require("./formatDuration");

// What each category counts, so "2 to go" can say what is being counted.
const UNITS = {
  sessions:   ["session", "sessions"],
  streaks:    ["day", "days"],
  skills:     ["level", "levels"],
  rhythm:     ["session", "sessions"],
  collection: ["theme", "themes"],
};

function progressFraction(award) {
  const threshold = Number(award.threshold ?? 0);
  const progress  = Number(award.progress ?? 0);
  return threshold > 0 ? Math.min(progress / threshold, 1) : 0;
}

function remainingAmount(award) {
  return Math.max(Number(award.threshold ?? 0) - Number(award.progress ?? 0), 0);
}

function remainingText(award) {
  const left     = remainingAmount(award);
  const category = String(award.category ?? "").toLowerCase();

  // Focus awards count minutes, which is unreadable as "399 to go".
  if (category === "focus") return `${formatDuration(left)} to go`;

  const unit = UNITS[category];
  if (!unit) return `${left} to go`;
  return `${left} ${left === 1 ? unit[0] : unit[1]} to go`;
}

// The awards worth showing as "Next up": locked, with a real target and some progress
// already made. An award you haven't started, or a one-off with nothing to count,
// isn't "next".
function isClosing(award) {
  const threshold = Number(award.threshold ?? 0);
  const progress  = Number(award.progress ?? 0);
  // Streak progress is the current streak, which resets, so it is never "next".
  if (award.category === "Streaks") return false;
  return !award.unlocked_at && threshold > 1 && progress > 0 && progress < threshold;
}

function byClosest(first, second) {
  return progressFraction(second) - progressFraction(first)
      || remainingAmount(first) - remainingAmount(second);
}

function pickNextUp(awards, limit = 3) {
  return awards.filter(isClosing).sort(byClosest).slice(0, limit);
}

// With nothing earned yet, the hero is the smallest first step.
function pickFirstStep(awards) {
  if (awards.some(award => award.unlocked_at)) return null;
  return awards
    .filter(award => !award.unlocked_at)
    .sort((first, second) => Number(first.threshold ?? 0) - Number(second.threshold ?? 0))[0] ?? null;
}

// earned: newest first. hero: the one to feature, the closest award. alsoClose: the next
// closest few. lockedRest: everything else still locked, closest first.
function splitAwards(awards, alsoCloseLimit = 2) {
  const earned = awards
    .filter(award => award.unlocked_at)
    .sort((first, second) => new Date(second.unlocked_at).getTime() - new Date(first.unlocked_at).getTime());

  const [closest, ...alsoClose] = pickNextUp(awards, alsoCloseLimit + 1);
  const hero = closest ?? pickFirstStep(awards);

  const featuredKeys = new Set([hero, ...alsoClose].filter(Boolean).map(award => award.key));
  const lockedRest = awards
    .filter(award => !award.unlocked_at && !featuredKeys.has(award.key))
    .sort((first, second) => progressFraction(second) - progressFraction(first));

  return { earned, hero, alsoClose, lockedRest };
}

// [{ category, items }] in the order each category first appears.
function groupByCategory(awards) {
  const groups = new Map();
  for (const award of awards) {
    const category = award.category ?? "Other";
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(award);
  }
  return [...groups.entries()].map(([category, items]) => ({ category, items }));
}

// The descriptions come from the server as full sentences; on a card they read better
// without the final full stop.
function stripFinalPeriod(text) {
  return String(text ?? "").replace(/\.\s*$/, "");
}

module.exports = {
  splitAwards, pickNextUp, groupByCategory, remainingText, progressFraction, stripFinalPeriod,
};
