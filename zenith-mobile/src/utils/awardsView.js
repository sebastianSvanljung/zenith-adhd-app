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

// Focus awards count minutes, which is unreadable as "399 to go".
function formatMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest  = minutes % 60;
  if (hours === 0) return `${rest}m`;
  if (rest === 0)  return `${hours}h`;
  return `${hours}h ${rest}m`;
}

function remainingText(award) {
  const left     = remainingAmount(award);
  const category = String(award.category ?? "").toLowerCase();

  if (category === "focus") return `${formatMinutes(left)} to go`;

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
  return !award.unlocked_at && threshold > 1 && progress > 0 && progress < threshold;
}

function byClosest(first, second) {
  return progressFraction(second) - progressFraction(first)
      || remainingAmount(first) - remainingAmount(second);
}

function pickNextUp(awards, limit = 3) {
  return awards.filter(isClosing).sort(byClosest).slice(0, limit);
}

// earned: newest first. nextUp: the closest few. lockedRest: everything else that is
// still locked, closest first.
function splitAwards(awards, nextUpLimit = 3) {
  const earned = awards
    .filter(award => award.unlocked_at)
    .sort((first, second) => new Date(second.unlocked_at).getTime() - new Date(first.unlocked_at).getTime());

  const nextUp     = pickNextUp(awards, nextUpLimit);
  const nextUpKeys = new Set(nextUp.map(award => award.key));

  const lockedRest = awards
    .filter(award => !award.unlocked_at && !nextUpKeys.has(award.key))
    .sort((first, second) => progressFraction(second) - progressFraction(first));

  return { earned, nextUp, lockedRest };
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
