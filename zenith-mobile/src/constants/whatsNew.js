// One entry per release worth announcing, oldest first. A returning user is
// shown every entry newer than the last one they saw, so someone who skipped a
// version still hears about it. New users get the current feature set through
// onboarding instead. Add the next release's entry at the END of the list.
export const WHATS_NEW_RELEASES = [
  {
    version: "1.3.0",
    icon:    "pulse-outline",
    title:   "Introducing: Focus Together!",
    body:    "See when your friends are currently focusing, right from the app. PRO+ shows exactly which skill and how long they've been at it.",
  },
  {
    version: "1.4.0",
    icon:    "calendar-outline",
    title:   "Plan it together",
    body:    "Schedule a Focus session with a friend. Pick a time and a length, they say yes, and you both get a reminder. Shortly before it starts, a card on your Dashboard gives you both the same random focus, and the session begins on its own if the app is open. Finished sessions now end on a new reward screen too: your skill's bar fills and any loot is revealed right there.",
  },
];

export const LATEST_WHATS_NEW_VERSION = WHATS_NEW_RELEASES[WHATS_NEW_RELEASES.length - 1].version;

export const WHATS_NEW_KEY = "zenith_whatsnew_seen_version";

// Positive when version a is newer than b. Compared number by number, so
// "1.10.0" is newer than "1.9.0" (a plain string comparison gets that wrong).
export function compareVersions(a, b) {
  const partsA = a.split(".").map(Number);
  const partsB = b.split(".").map(Number);
  const length = Math.max(partsA.length, partsB.length);
  for (let index = 0; index < length; index++) {
    const difference = (partsA[index] ?? 0) - (partsB[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

// What to show someone who last saw `lastSeenVersion` (null if never recorded,
// e.g. a reinstall): every newer release, or just the newest when there is no
// record, since there is no way to know how much of the history they have seen.
export function releasesToShow(lastSeenVersion) {
  if (!lastSeenVersion) return [WHATS_NEW_RELEASES[WHATS_NEW_RELEASES.length - 1]];
  return WHATS_NEW_RELEASES.filter(release => compareVersions(release.version, lastSeenVersion) > 0);
}
