import { getRankTitle } from "../utils/ranks";

// Sample data for the Debug screen, so every celebration and overlay can be
// opened on demand without earning it. Nothing here is sent to the server.

export const SCREEN_LINKS = [
  { label: "Leaderboard",           detail: "Hidden for now",                      route: "Leaderboard" },
  { label: "Friends",               detail: "Hidden for now",                      route: "Friends" },
  { label: "Focus Together",        detail: "Hidden for now",                      route: "FocusTogether" },
  { label: "Schedule a session",    detail: "Focus Together, step two",            route: "ScheduleFocusSession" },
  { label: "Weekly recap",          detail: "Hidden until a later version",        route: "WeeklyRecap" },
  { label: "Refund policy",         detail: "Opened from Settings",                route: "Refund" },
  { label: "Privacy policy",        detail: "Opened from Settings",                route: "Privacy" },
  { label: "Terms of service",      detail: "Opened from Settings",                route: "Terms" },
];

export const LEVEL_UP_PREVIEWS = [
  {
    label:  "Rank level up",
    detail: "An ordinary step, level 3",
    data:   { type: "totalLevelUp", level: 3, previousLevel: 2, xpGain: 703 },
  },
  {
    label:  "Rank level up, jump over a rank",
    detail: "Level 4 to 6, becomes a Starter once",
    data:   { type: "totalLevelUp", level: 6, previousLevel: 4, xpGain: 703 },
  },
  {
    label:  "Rank level up, past the top",
    detail: "Level 101, an ordinary step",
    data:   { type: "totalLevelUp", level: 101, previousLevel: 100, xpGain: 703 },
  },
  {
    label:  "Streak milestone, day 7",
    detail: "Credits only, no drop at day 7",
    data:   { type: "milestone", days: 7, credits_earned: 150, loot: null, shield_unlocked: false },
  },
  {
    label:  "Streak milestone, day 14",
    detail: "Credits only",
    data:   { type: "milestone", days: 14, credits_earned: 300, loot: null, shield_unlocked: false },
  },
  {
    label:  "Streak milestone, day 30",
    detail: "Credits and the Streak Shield",
    data:   { type: "milestone", days: 30, credits_earned: 500, loot: null, shield_unlocked: true },
  },
  {
    label:  "Streak milestone, shield is back",
    detail: "Day 30 again after a break, only the shield",
    data:   { type: "milestone", days: 30, credits_earned: 0, loot: null, shield_unlocked: true },
  },
  {
    label:  "Streak milestone, day 60",
    detail: "Credits only",
    data:   { type: "milestone", days: 60, credits_earned: 1000, loot: null, shield_unlocked: false },
  },
  {
    label:  "Streak milestone, day 100",
    detail: "Credits only, with gold trim",
    data:   { type: "milestone", days: 100, credits_earned: 2500, loot: null, shield_unlocked: false },
  },
  {
    label:  "Skill at level 99",
    detail: "First prestige of the skill",
    data:   { type: "skill99", skillName: "Vitality", previousLevel: 98, prestigeLevelBefore: 0 },
  },
  {
    label:  "Skill at level 99, second prestige",
    detail: "No immunity line the second time",
    data:   { type: "skill99", skillName: "Logic Flow", previousLevel: 97, prestigeLevelBefore: 1 },
  },
  {
    label:  "Skill at level 99, with rank",
    detail: "The rank went up in the same session",
    data:   { type: "skill99", skillName: "Recovery", previousLevel: 98, prestigeLevelBefore: 0, rankLevel: 14 },
  },
];

const rankUp = (level, previousLevel) => ({ type: "totalLevelUp", level, previousLevel, xpGain: 703 });

// One preview for reaching each rank, and a few ordinary steps inside ranks.
export const NEW_RANK_PREVIEWS = [5, 10, 15, 20, 30, 40, 50, 60, 75, 90, 100].map(level => ({
  label: `New rank, level ${level}, ${getRankTitle(level)}`,
  data:  rankUp(level, level - 1),
}));

export const RANK_STEP_PREVIEWS = [3, 7, 12, 25, 45, 80, 99].map(level => ({
  label: `Step, level ${level}, ${getRankTitle(level)}`,
  data:  rankUp(level, level - 1),
}));

// Skill cards for the Debug screen: ready, prestiged at several counts (twelve on the
// longest skill name), ready again, and a skill that was never trained.
export const SKILL_CARD_PREVIEWS = [
  { label: "Ready to prestige", skill: { skill_name: "Vitality", current_level: 99, current_xp: 0, next_level_xp: 100, prestige_level: 0 } },
  { label: "Prestiged once, back at level 1", skill: { skill_name: "Learning", current_level: 1, current_xp: 0, next_level_xp: 100, prestige_level: 1 } },
  { label: "Prestiged three times", skill: { skill_name: "Momentum", current_level: 42, current_xp: 40, next_level_xp: 100, prestige_level: 3 } },
  { label: "Prestiged twelve times, longest name", skill: { skill_name: "Environment", current_level: 12, current_xp: 38, next_level_xp: 100, prestige_level: 12 } },
  { label: "Ready again, prestiged twice", skill: { skill_name: "Discipline", current_level: 99, current_xp: 0, next_level_xp: 100, prestige_level: 2 } },
  { label: "Never trained", skill: { skill_name: "Creativity", current_level: 1, current_xp: 0, next_level_xp: 100, prestige_level: 0 } },
];

export const PRESTIGE_SHEET_PREVIEWS = [
  { label: "Prestige sheet, first prestige", skill: { skill_name: "Vitality", prestige_level: 0 }, hasEverPrestiged: false },
  { label: "Prestige sheet, later prestige", skill: { skill_name: "Learning", prestige_level: 1 }, hasEverPrestiged: true },
];

const SECOND_ASCENT = { key: "prestige_1", title: "Second Ascent", category: "Skills", lootRarity: "Epic" };

const prestige = (skillName, prestigeLevel, extra = {}) => ({
  skillName, prestigeLevel, creditReward: 3500, redzoneImmunity: prestigeLevel === 1, ...extra,
});

export const PRESTIGE_PREVIEWS = [
  { label: "Prestige", detail: "The first ever, with Second Ascent", data: prestige("Vitality", 1, { achievements: [SECOND_ASCENT] }) },
  { label: "Prestige, later", detail: "A second prestige, no achievement", data: prestige("Logic Flow", 2) },
  { label: "Prestige 38", detail: "Too long for a roman numeral", data: prestige("Environment", 38) },
  {
    label:  "Prestige, two achievements",
    detail: "One row and a plus 1 more line",
    data:   prestige("Recovery", 1, { achievements: [SECOND_ASCENT, { key: "skill_99", title: "Maxed Out", category: "Skills", lootRarity: "Legendary" }] }),
  },
];

export const LEADERBOARD_WIN_PREVIEW = { credits: 500, activeDays: 5 };

export const DROP_PREVIEWS = ["Junk", "Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"].map(rarity => ({
  label: `${rarity} drop`,
  drop:  { rarity, credits_earned: 120 },
}));

// The session the reward screen is collecting. The id is not a real task, which
// is why the result below comes from a local function and not the server.
export const DEBUG_CONTRACT = {
  id:               "debug-session",
  title:            "Write the weekly report",
  skill_name:       "Vitality",
  duration_minutes: 30,
  neural_mult:      1,
  stake_amount:     0,
};

const PLAIN_SKILL_PROGRESS = { level_before: 4, level_after: 4, fraction_before: 0.2, fraction_after: 0.55 };

export const REWARD_SCREEN_PREVIEWS = [
  {
    label:  "Plain session",
    detail: "XP and a skill bar, nothing else",
    result: { reward: 150, credited_minutes: 30, neural_mult: 1, skill_name: "Vitality", skill_progress: PLAIN_SKILL_PROGRESS, credits_earned: 0 },
  },
  {
    label:  "First session ever",
    detail: "The warm first-time line",
    result: { reward: 90, credited_minutes: 15, neural_mult: 1, first_session: true, skill_name: "Vitality", skill_progress: PLAIN_SKILL_PROGRESS, credits_earned: 0 },
  },
  {
    label:  "Level up and an achievement",
    detail: "Skill level 5 to 6, streak bonus, Epic drop",
    result: {
      reward: 703, credited_minutes: 30, neural_mult: 1.25, skill_name: "Vitality",
      skill_progress: { level_before: 5, level_after: 6, fraction_before: 0.8, fraction_after: 0.25 },
      credits_earned: 40, streak_bonus: 25, user: { streak: 7 },
      achievements_unlocked: [{ key: "ignition", title: "Ignition", credits: 0 }],
      drop: { rarity: "Epic", credits_earned: 120 },
    },
  },
  {
    label:  "Biggest haul",
    detail: "Three achievements, a milestone, a Mythic drop",
    result: {
      reward: 1240, credited_minutes: 60, neural_mult: 1.5, skill_name: "Vitality",
      skill_progress: { level_before: 98, level_after: 99, fraction_before: 0.9, fraction_after: 0.1 },
      credits_earned: 300, streak_bonus: 50, comeback_bonus: 100, skill_milestone_credits: 200, user: { streak: 30 },
      focus_milestones: [{ minutes: 6000, credits_earned: 500, loot: { rarity: "Rare", credits_earned: 350 } }],
      achievements_unlocked: [
        { key: "ignition",  title: "Ignition",  credits: 0 },
        { key: "locked_in", title: "Locked In", credits: 0 },
        { key: "inferno",   title: "Inferno",   credits: 0 },
      ],
      drop: { rarity: "Mythic", credits_earned: 900 },
    },
  },
  {
    label:  "Red Zone session",
    detail: "Half rewards, shown in red",
    result: { reward: 75, credited_minutes: 30, neural_mult: 0.5, skill_name: "Vitality", skill_progress: PLAIN_SKILL_PROGRESS, credits_earned: 0 },
  },
  {
    label:  "Collect fails, offline",
    detail: "The retry state",
    failure: { message: "Network Error" },
  },
  {
    label:  "Collect fails, already collected",
    detail: "The already-collected state",
    failure: { message: "Conflict", response: { data: { error: "TASK_ALREADY_COMPLETED" } } },
  },
];

export const PLAN_MOMENT_PREVIEWS = [
  { label: "Bought PRO",           moment: { role: "PRO" } },
  { label: "Bought ELITE",         moment: { role: "ELITE" } },
  { label: "Upgraded PRO to ELITE", moment: { role: "ELITE", fromRole: "PRO" } },
  { label: "Restored PRO, renews",    moment: { role: "PRO", source: "restore", endsAt: "2026-12-25T12:00:00Z", renews: true } },
  { label: "Restored ELITE, cancelled", moment: { role: "ELITE", source: "restore", endsAt: "2026-12-25T12:00:00Z", renews: false } },
];

export const LOADING_PREVIEWS = [
  { label: "Loading",                 detail: "The launch screen",               error: null },
  { label: "Cannot reach the server", detail: "Offline, with a retry button",    error: { kind: "failed" } },
  { label: "Account suspended",       detail: "Without a reason from the server", error: { kind: "banned" } },
  { label: "Account suspended, with a reason", detail: "Reason shown, appeal line always there", error: { kind: "banned", message: "Automated activity on the leaderboard." } },
];

export const TOAST_SAMPLES = [
  { id: "toast-success", type: "success",     message: "Daily challenge complete", value: "+150 ⊛" },
  { id: "toast-info",    type: "info",        message: "Already claimed today" },
  { id: "toast-streak",  type: "streak_lost", message: "Streak ended", detail: "12 days was solid. Come back whenever you're ready" },
  { id: "toast-error",   type: "error",       message: "Couldn't pause the session", detail: "Check your connection and try again" },
];
