// The releases the card after an update can show, oldest first. Only the newest unseen one is
// shown, with a pointer to Release Notes for any before it, so just the last few are kept here.
// New users get the current features from onboarding instead. Add the next release at the END.
//
// Each point is one idea, short enough to read at a glance, with the name of a glyph from
// constants/glyphs.js drawn beside it.
export const WHATS_NEW_RELEASES = [
  {
    version: "1.7.0",
    title:   "Finishing a session just got more fun",
    points: [
      { glyph: "reward", text: "A brand new reward screen" },
      { glyph: "ruler",  text: "New 10, 20 and 45 minute sessions" },
      { glyph: "run",    text: "Real sounds and haptics" },
    ],
  },
  {
    version: "1.8.0",
    title:   "The redesign continues",
    points: [
      { glyph: "sky",        text: "The sky now matches the app icon" },
      { glyph: "Creativity", text: "Twelve skills, twelve new icons" },
      { glyph: "reward",     text: "Rank-ups and streaks, rebuilt too" },
    ],
  },
  {
    version: "1.9.0",
    title:   "Deep Focus Mode",
    points: [
      { glyph: "lockedApp", text: "Lock chosen apps while you focus" },
      { glyph: "start",     text: "A new session screen with a timer ring" },
      { glyph: "reward",    text: "A new reward screen around your skill" },
    ],
  },
];

export const LATEST_WHATS_NEW_VERSION = WHATS_NEW_RELEASES[WHATS_NEW_RELEASES.length - 1].version;

// Renamed from "zenith_whatsnew_seen_version" when the 1.9.0 card was rewritten, so a phone that had
// already closed the first version of it sees the new one once. Rename it again to do that for a later rewrite.
export const WHATS_NEW_KEY = "zenith_whatsnew_seen_version_v2";

// Positive when version a is newer than b. Compared number by number, so
// "1.10.0" is newer than "1.9.0" (a plain string comparison gets that wrong).
export function compareVersions(versionA, versionB) {
  const partsA = versionA.split(".").map(Number);
  const partsB = versionB.split(".").map(Number);
  const length = Math.max(partsA.length, partsB.length);
  for (let index = 0; index < length; index++) {
    const difference = (partsA[index] ?? 0) - (partsB[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * What to show someone who last saw `lastSeenVersion`: the newest release they have not seen,
 * and how many others came before it, or null when there is nothing new. With no record (a
 * reinstall) there is no way to know what they have seen, so nothing counts as earlier.
 *
 * @param {string | null} lastSeenVersion
 * @returns {{ release: typeof WHATS_NEW_RELEASES[number], missedCount: number } | null}
 */
export function whatsNewFor(lastSeenVersion) {
  const unseen = lastSeenVersion
    ? WHATS_NEW_RELEASES.filter(release => compareVersions(release.version, lastSeenVersion) > 0)
    : WHATS_NEW_RELEASES.slice(-1);
  if (unseen.length === 0) return null;
  return { release: unseen[unseen.length - 1], missedCount: unseen.length - 1 };
}
