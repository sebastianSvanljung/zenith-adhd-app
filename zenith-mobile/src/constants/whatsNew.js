// One entry per release worth announcing, oldest first. A returning user is
// shown every entry newer than the last one they saw, so someone who skipped a
// version still hears about it. New users get the current feature set through
// onboarding instead. Add the next release's entry at the END of the list.
//
// Each release is a headline icon and title plus a few short lines (`points`), each
// with its own icon. People skim this on launch, so a line should be readable at a
// glance: one idea, no full stop needed.
export const WHATS_NEW_RELEASES = [
  {
    version: "1.3.0",
    icon:    "pulse-outline",
    title:   "Introducing: Focus Together!",
    points: [
      { icon: "people-outline", text: "See when a friend is focusing right now" },
      { icon: "eye-outline",    text: "PRO+ also shows their skill and how long they've been at it" },
    ],
  },
  {
    version: "1.4.0",
    icon:    "calendar-outline",
    title:   "Plan it together",
    points: [
      { icon: "calendar-outline",      text: "Schedule a session with a friend: pick a time and a length" },
      { icon: "notifications-outline", text: "You both get a reminder, then a countdown card on your Dashboard" },
      { icon: "shuffle-outline",       text: "Same random skill and task for you both, and it starts on its own if the app is open" },
      { icon: "gift-outline",          text: "A new reward screen: your skill's bar fills and loot is revealed right there" },
    ],
  },
  {
    version: "1.5.0",
    icon:    "happy-outline",
    title:   "Tell Tamiro how it went!",
    points: [
      { icon: "checkmark-circle-outline",    text: "Rate a session — Locked in, Okay, or Distracted — right on the reward screen" },
      { icon: "create-outline",              text: "Add a private note only you ever see" },
      { icon: "bulb-outline",                text: "Insights starts spotting patterns once you've rated a few" },
      { icon: "gift-outline",                text: "Loot drops now open as a gift box in their rarity's color" },
    ],
  },
  {
    version: "1.6.0",
    icon:    "sparkles-outline",
    title:   "Zenith is now Tamiro!",
    points: [
      { icon: "checkmark-circle-outline",  text: "Same app, same account, same progress — just a new name and icon" },
      { icon: "color-palette-outline",     text: "A new aurora look, on the icon and in the sky itself" },
      { icon: "shield-checkmark-outline",  text: "Nothing to do on your end — you're already signed in as you" },
    ],
  },
  {
    version: "1.6.1",
    icon:    "ribbon-outline",
    title:   "A Prestige worth celebrating!",
    points: [
      { icon: "ribbon-outline",         text: "A real congratulations when you Prestige" },
      { icon: "flame-outline",          text: "REDZONE is now just \"Red Zone\" everywhere! Easier to read & understand" },
      { icon: "checkmark-done-outline", text: "Fixed popups colliding at the end of a session" },
      { icon: "document-text-outline",  text: "Free tier can now save a task template" },
      { icon: "eye-off-outline",        text: "Paused Focus Together & the Leaderboard for now — too few people to make them mean anything yet" },
    ],
  },
  {
    version: "1.7.0",
    icon:    "sparkles-outline",
    title:   "Finishing a session just got way more fun!",
    points: [
      { icon: "gift-outline",      text: "A brand new reward screen" },
      { icon: "resize-outline",    text: "New 10, 20 and 45 minute sessions" },
      { icon: "hand-left-outline", text: "Real sounds and haptics" },
    ],
  },
];

export const LATEST_WHATS_NEW_VERSION = WHATS_NEW_RELEASES[WHATS_NEW_RELEASES.length - 1].version;

export const WHATS_NEW_KEY = "zenith_whatsnew_seen_version";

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

// What to show someone who last saw `lastSeenVersion` (null if never recorded,
// e.g. a reinstall): every newer release, or just the newest when there is no
// record, since there is no way to know how much of the history they have seen.
export function releasesToShow(lastSeenVersion) {
  if (!lastSeenVersion) return [WHATS_NEW_RELEASES[WHATS_NEW_RELEASES.length - 1]];
  return WHATS_NEW_RELEASES.filter(release => compareVersions(release.version, lastSeenVersion) > 0);
}
