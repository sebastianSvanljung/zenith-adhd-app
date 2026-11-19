// Achievement definitions live here rather than in a database table on purpose:
// the skills table drifting out of sync with the code is exactly the problem that
// v8_seed_skills.sql caused. Only unlocks are persisted (user_achievements) —
// definitions are code, served to the client so there is one source of truth.
//
// description is deliberately retroactive: "Completed 50 sessions". These recognise what
// someone already did, and framing them as targets turns the screen into a chore list.
// howToEarn is the instruction, shown only when a card is flipped, never up front.
//
// metric   — key on the stats object built by buildAchievementStats()
// threshold— value the stat must reach (>=)
// lootRarity — how rare the award is (null for the plainest). Pays nothing; the name stays
//              because installed app versions read it from the API.

const ACHIEVEMENTS = [
  // ── Sessions ────────────────────────────────────────────────────────────────
  { key: "sessions_1",    category: "Sessions", title: "Ignition",         description: "Completed your first session.",        metric: "sessionsCompleted", threshold: 1,   lootRarity: null, howToEarn: "Finish your first focus session." },
  { key: "sessions_10",   category: "Sessions", title: "On a Roll",        description: "Completed 10 sessions.",               metric: "sessionsCompleted", threshold: 10,  lootRarity: "Uncommon", howToEarn: "Finish 10 focus sessions." },
  { key: "sessions_50",   category: "Sessions", title: "Locked In",        description: "Completed 50 sessions.",               metric: "sessionsCompleted", threshold: 50,  lootRarity: "Rare", howToEarn: "Finish 50 focus sessions." },
  { key: "sessions_100",  category: "Sessions", title: "Centurion",        description: "Completed 100 sessions.",              metric: "sessionsCompleted", threshold: 100, lootRarity: "Epic", howToEarn: "Finish 100 focus sessions." },
  { key: "sessions_500",  category: "Sessions", title: "Relentless",       description: "Completed 500 sessions.",              metric: "sessionsCompleted", threshold: 500, lootRarity: "Mythic", howToEarn: "Finish 500 focus sessions." },

  // ── Focus time ──────────────────────────────────────────────────────────────
  { key: "minutes_60",    category: "Focus",    title: "In the Zone",      description: "Focused for a total of 1 hour.",       metric: "focusMinutes", threshold: 60,   lootRarity: null, howToEarn: "Focus for 1 hour in total." },
  { key: "minutes_600",   category: "Focus",    title: "Tunnel Vision",    description: "Focused for a total of 10 hours.",     metric: "focusMinutes", threshold: 600,  lootRarity: "Rare", howToEarn: "Focus for 10 hours in total." },
  { key: "minutes_3000",  category: "Focus",    title: "Flow State",       description: "Focused for a total of 50 hours.",     metric: "focusMinutes", threshold: 3000, lootRarity: "Epic", howToEarn: "Focus for 50 hours in total." },
  { key: "minutes_6000",  category: "Focus",    title: "Time Bender",      description: "Focused for a total of 100 hours.",    metric: "focusMinutes", threshold: 6000, lootRarity: "Legendary", howToEarn: "Focus for 100 hours in total." },

  // ── Streaks ─────────────────────────────────────────────────────────────────
  { key: "streak_7",      category: "Streaks",  title: "Heating Up",       description: "Reached a 7-day streak.",              metric: "bestStreak", threshold: 7,   lootRarity: "Uncommon", howToEarn: "Keep a streak going for 7 days." },
  { key: "streak_14",     category: "Streaks",  title: "On Fire",          description: "Reached a 14-day streak.",             metric: "bestStreak", threshold: 14,  lootRarity: "Rare", howToEarn: "Keep a streak going for 14 days." },
  { key: "streak_30",     category: "Streaks",  title: "Inferno",          description: "Reached a 30-day streak.",             metric: "bestStreak", threshold: 30,  lootRarity: "Epic", howToEarn: "Keep a streak going for 30 days." },
  { key: "streak_60",     category: "Streaks",  title: "Wildfire",         description: "Reached a 60-day streak.",             metric: "bestStreak", threshold: 60,  lootRarity: "Legendary", howToEarn: "Keep a streak going for 60 days." },
  { key: "streak_100",    category: "Streaks",  title: "Eternal Flame",    description: "Reached a 100-day streak.",            metric: "bestStreak", threshold: 100, lootRarity: "Mythic", howToEarn: "Keep a streak going for 100 days." },

  // ── Skills ──────────────────────────────────────────────────────────────────
  { key: "skill_25",      category: "Skills",   title: "Honed",            description: "Took a skill to level 25.",            metric: "highestSkillLevel", threshold: 25, lootRarity: "Uncommon", howToEarn: "Take any skill to level 25." },
  { key: "skill_50",      category: "Skills",   title: "Virtuoso",         description: "Took a skill to level 50.",            metric: "highestSkillLevel", threshold: 50, lootRarity: "Rare", howToEarn: "Take any skill to level 50." },
  { key: "skill_99",      category: "Skills",   title: "Maxed Out",        description: "Took a skill to level 99.",            metric: "highestSkillLevel", threshold: 99, lootRarity: "Legendary", howToEarn: "Take any skill to level 99." },
  { key: "skills_all_10", category: "Skills",   title: "Full Arsenal",     description: "Every skill above level 10.",          metric: "skillsAboveTen",    threshold: 12, lootRarity: "Epic", howToEarn: "Take every skill above level 10." },
  { key: "prestige_1",    category: "Skills",   title: "Second Ascent",    description: "Prestiged a skill for the first time.", metric: "prestigeTotal",    threshold: 1,  lootRarity: "Epic", howToEarn: "Prestige a skill for the first time." },

  // ── Neural Clock ────────────────────────────────────────────────────────────
  { key: "peak_10",       category: "Rhythm",   title: "Dawn Raider",      description: "Completed 10 sessions in the Peak window.",       metric: "peakSessions",       threshold: 10, lootRarity: "Uncommon", howToEarn: "Finish 10 sessions in the Peak window." },
  { key: "peak_50",       category: "Rhythm",   title: "Sunbreaker",       description: "Completed 50 sessions in the Peak window.",       metric: "peakSessions",       threshold: 50, lootRarity: "Rare", howToEarn: "Finish 50 sessions in the Peak window." },
  { key: "hyper_10",      category: "Rhythm",   title: "After Dark",       description: "Completed 10 sessions in the Hyperfocus window.", metric: "hyperfocusSessions", threshold: 10, lootRarity: "Uncommon", howToEarn: "Finish 10 sessions in the Hyperfocus window." },
  { key: "hyper_50",      category: "Rhythm",   title: "Midnight Oil",     description: "Completed 50 sessions in the Hyperfocus window.", metric: "hyperfocusSessions", threshold: 50, lootRarity: "Rare", howToEarn: "Finish 50 sessions in the Hyperfocus window." },

  // ── Collection ──────────────────────────────────────────────────────────────
  { key: "themes_1",      category: "Collection", title: "Fresh Paint",    description: "Unlocked your first theme.",           metric: "themesOwned", threshold: 1,  lootRarity: null, howToEarn: "Unlock your first theme in the Shop." },
  { key: "themes_5",      category: "Collection", title: "Trendsetter",    description: "Unlocked 5 themes.",                   metric: "themesOwned", threshold: 5,  lootRarity: "Rare", howToEarn: "Unlock 5 themes in the Shop." },
  { key: "themes_all",    category: "Collection", title: "Full Spectrum",  description: "Unlocked every theme.",                metric: "themesOwned", threshold: 12, lootRarity: "Legendary", howToEarn: "Unlock every theme in the Shop." },

  // ── Leaderboard ─────────────────────────────────────────────────────────────
  // Unlike every other category, these depend on having an active friend circle,
  // not just personal effort — kept to four entries and no Mythic tier since the
  // difficulty isn't fully within the user's own control.
  { key: "leaderboard_win_1",    category: "Leaderboard", title: "Circle Champion", description: "Topped your circle's weekly leaderboard.",          metric: "leaderboardWins",         threshold: 1,  lootRarity: "Rare", howToEarn: "Finish first on your circle’s weekly leaderboard." },
  { key: "leaderboard_win_10",   category: "Leaderboard", title: "Reigning",        description: "Topped your circle's weekly leaderboard 10 times.", metric: "leaderboardWins",         threshold: 10, lootRarity: "Legendary", howToEarn: "Finish first on your circle’s weekly leaderboard 10 times." },
  { key: "leaderboard_streak_3", category: "Leaderboard", title: "Back-to-Back",    description: "Topped your circle's leaderboard 3 weeks running.", metric: "leaderboardWinStreak",    threshold: 3,  lootRarity: "Epic", howToEarn: "Win your circle’s leaderboard 3 weeks in a row." },
  { key: "leaderboard_perfect",  category: "Leaderboard", title: "Flawless Week",   description: "Won a leaderboard week with all 7 days active.",    metric: "leaderboardPerfectWeeks", threshold: 1,  lootRarity: "Rare", howToEarn: "Win a leaderboard week while active on all 7 days." },
];

const ACHIEVEMENTS_BY_KEY = new Map(ACHIEVEMENTS.map(entry => [entry.key, entry]));

// Awards whose feature is switched off: never unlocked, hidden unless already earned.
const SEALED_CATEGORIES = new Set(["Leaderboard"]);

function isSealed(definition) {
  return SEALED_CATEGORIES.has(definition.category);
}

module.exports = { ACHIEVEMENTS, ACHIEVEMENTS_BY_KEY, isSealed };
