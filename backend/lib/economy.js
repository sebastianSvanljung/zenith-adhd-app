// Stake amounts per duration — mirrors client getMissionStakes but is authoritative.
// Red Zone (0–4am in the player's local time) halves the stake so the server, not the client, decides.
const STAKE_BY_DURATION      = { 5: 250, 10: 650, 15: 1200, 20: 2000, 30: 4000, 45: 6800, 60: 10000, 90: 15800, 120: 30000 };
const SESSION_CR_BY_DURATION = { 5:  25, 10:  45, 15:   60, 20:   80, 30:  120, 45:  170, 60:   220, 90: 320, 120:   420 };

// The hour of day (0-23) it is right now for a player in the given IANA timezone
// (e.g. "Europe/Helsinki"). The Red Zone and Neural Clock windows are described to
// players in their own local time, so this is what decides which window applies —
// not the server's clock, which is UTC. A missing or invalid timezone falls back
// to UTC, so a bad stored value can never stop a session from starting.
function getLocalHour(timezone, now = new Date()) {
  try {
    const hour = new Intl.DateTimeFormat("en-US", {
      hour:      "numeric",
      hourCycle: "h23",
      timeZone:  timezone || "UTC",
    }).format(now);
    return Number(hour);
  } catch {
    return now.getUTCHours();
  }
}

// Both functions take the hour as a parameter so a caller can ask them about
// the same moment: session creation reads the clock once and passes that hour
// to both, so the stake and the multiplier can never come from different windows.
function calculateStake(durationMinutes, hour = new Date().getHours()) {
  const base = STAKE_BY_DURATION[durationMinutes] ?? Math.floor(Number(durationMinutes) * 10);
  return (hour >= 0 && hour < 5) ? Math.floor(base / 2) : base;
}

// Returns the skill-XP multiplier for an hour of the day. Decided when a
// session STARTS (stored on the task) and applied to skill XP at completion.
// stakeXp is Red-Zone-adjusted by calculateStake — this covers the skill XP side.
function getNeuralMult(hour = new Date().getHours()) {
  if (hour >= 0  && hour < 5)  return 0.5;  // Red Zone — halves skill XP to match halved stake
  if (hour >= 8  && hour < 11) return 1.25; // Peak window
  if (hour >= 22)              return 1.5;  // Hyperfocus window — best XP of the day
  return 1.0;
}

// The multiplier a finishing session actually earns: the one locked in when it
// started, or — for sessions created before that was stored (NULL) — whatever
// the clock says now, as before. Prestige immunity is applied on top either
// way, since it depends on the skill's level at completion.
function resolveSessionNeuralMult(lockedMult, prestigeLevel) {
  const baseMult = lockedMult == null ? getNeuralMult() : Number(lockedMult);
  return applyPrestigeImmunity(baseMult, prestigeLevel);
}

// How far through its current level a skill is, from 0 to 1. What the reward
// screen's progress bar shows, so the raw XP number never has to leave the
// server (skill cards deliberately show level + bar, never XP).
function skillProgressFraction(xp, xpRequired) {
  if (!xpRequired || xpRequired <= 0) return 0;
  return Math.min(1, Math.max(0, xp / xpRequired));
}

// First Prestige perk: a skill mastered enough to prestige is immune to its
// own Red Zone penalty from then on. Peak and Hyperfocus bonuses still apply in
// full — this only floors the penalty multiplier, it doesn't cap the upside.
function applyPrestigeImmunity(neuralMult, prestigeLevel) {
  if (prestigeLevel > 0 && neuralMult < 1) return 1.0;
  return neuralMult;
}

// Rank (the account-wide level) pools XP from every session regardless of
// which skill it was tagged to, while a skill only ever gets XP from sessions
// tagged to it — so at full rate, Rank races far ahead of any individual
// skill's level for anyone who spreads sessions across multiple skills.
// Dampened to 75% here, specifically for Rank's own progress — the lifetime
// total and the session's displayed XP reward are untouched, since those
// should still reflect what was actually earned.
const RANK_XP_MULTIPLIER = 0.75;

function applyRankXpMultiplier(totalXpGained) {
  return Math.floor(totalXpGained * RANK_XP_MULTIPLIER);
}

// A lapsed user is eligible for the once-per-absence re-engagement push once
// they've been away 7+ days. Kept as its own function, separate from the SQL
// query that fetches candidates, so the threshold is unit-testable without a
// database — mirrors how getNeuralMult keeps its own threshold logic isolated.
const REENGAGEMENT_THRESHOLD_DAYS = 7;
function isEligibleForReengagementPush(daysSinceLastSession) {
  return daysSinceLastSession >= REENGAGEMENT_THRESHOLD_DAYS;
}

// One active task at a time, for every tier — this app is built around a
// single focus session, not a queue to manage, so running several at once
// was never a real capability to sell. Not a monetization lever.
const TIER_MAX_TASKS = { 0: 1, 1: 1, 2: 1 };
const LOOT_DROP_CHANCE = 0.25; // Flat 1-in-4 chance for all tiers

// Saved task templates — comfort/capacity, same category as history depth;
// still tier-gated on purpose (unlike Prestige), since it never touches XP,
// loot, or progression. FREE gets one — enough to prove the feature out, not
// enough to replace PRO's real capacity.
const TIER_MAX_TEMPLATES = { 0: 1, 1: 5, 2: Infinity };
const TIER_MAX_PAUSE_SECONDS = { 0: 180, 1: 480, 2: 900 };


// Server-side cosmetic prices for purchase validation.
// null = tier-only (subscription required, not purchaseable with credits).
// All purchasable cosmetics with their credit price.
// Classic is free (not listed — purchase attempt returns COSMETIC_NOT_FOUND).
// PRO/ELITE themes require the matching subscription tier before the credit purchase is allowed.
const COSMETICS_PRICES = {
  cobalt: 4500, amber: 4500, crimson: 6000, violet: 7500, jade: 9000,
  neon: 6000, arctic: 6000, solar: 7500,
  nebula: 9000, obsidian: 9000, ember: 10500,
  rain: 600, library: 600, lofi: 900, cyberpunk: 1200,
};


// Consumable prices — deducted on purchase, effect applied immediately.
const CONSUMABLE_PRICES = {
  streak_rescue: 550,
};

// Milestone rewards at specific streak counts.
// credits: flat CR award. lootRarity: null means no guaranteed loot.
// shieldUnlock: whether this milestone grants a streak shield.
const STREAK_MILESTONES = {
  7:   { credits: 150,  lootRarity: null,        shieldUnlock: false },
  14:  { credits: 300,  lootRarity: "Rare",       shieldUnlock: false },
  30:  { credits: 500,  lootRarity: "Epic",       shieldUnlock: true  },
  60:  { credits: 1000, lootRarity: "Legendary",  shieldUnlock: false },
  100: { credits: 2500, lootRarity: "Mythic",     shieldUnlock: false },
};

async function calculateNeuralCost(baseLoad, userId, client) {
  const neuralHour = new Date().getHours();

  let timeModifier = 1.0;
  let timeLabel = null;

  if (neuralHour >= 8 && neuralHour < 11) {
    timeModifier = 0.9;
    timeLabel = "Peak Sync";
  } else if (neuralHour >= 14 && neuralHour < 16) {
    timeModifier = 1.3;
    timeLabel = "Drag";
  } else if (neuralHour >= 22 || neuralHour < 2) {
    timeModifier = 0.8;
    timeLabel = "Hyperfocus";
  }

  const fatigueRes = await client.query(
    `SELECT COALESCE(SUM(duration_minutes), 0) AS total_minutes
     FROM tasks
     WHERE user_id::text = $1
       AND status = 'SUCCESS'
       AND completed_at >= NOW() - INTERVAL '4 hours'`,
    [String(userId)],
  );
  const totalMinutes = parseFloat(fatigueRes.rows[0].total_minutes);
  const fatiguePenalty = totalMinutes > 120 ? 1.1 : 1.0;

  const neuralFinalCost = Math.ceil(baseLoad * timeModifier * fatiguePenalty);

  return { finalCost: neuralFinalCost, timeModifier, fatiguePenalty, timeLabel };
}

function getEffectiveAccountTier(accountTier) {
  return accountTier ?? 0;
}

// Flat credit reward every 10 skill levels, once per skill per account — not
// reset by Prestige. Reaching 99 already takes real time; re-farming these on
// every prestige cycle would turn a milestone into a grind loop. Kept well
// under the Mythic-based prestige reward so prestige stays the biggest moment.
const SKILL_LEVEL_MILESTONES = {
  10: 50,
  20: 75,
  30: 100,
  40: 150,
  50: 200,
  60: 300,
  70: 400,
  80: 500,
  90: 750,
};

// Returns every milestone threshold strictly between the old and new level —
// a single session can cross more than one (e.g. a big XP gain taking a skill
// from level 8 to level 22 crosses both 10 and 20). Kept separate from the SQL
// insert loop so the crossing logic itself is unit-testable without a database.
function crossedSkillLevelMilestones(oldLevel, newLevel) {
  return Object.keys(SKILL_LEVEL_MILESTONES)
    .map(Number)
    .filter(threshold => threshold > oldLevel && threshold <= newLevel);
}

// Lifetime focus-time milestones, keyed in minutes (900 = 15h, 3000 = 50h,
// 6000 = 100h) to match credited_minutes/total_focus_minutes everywhere else
// in this file. Separate from streak/skill milestones on purpose — this is
// about total real-world time invested, not day-to-day consistency or
// mastery of any one skill. credits + guaranteed loot only for now; no
// cosmetic tied to these yet.
const FOCUS_TIME_MILESTONES = {
  900:  { credits: 300,  lootRarity: "Rare"      }, // 15h
  3000: { credits: 750,  lootRarity: "Epic"      }, // 50h
  6000: { credits: 1500, lootRarity: "Legendary" }, // 100h
};

function crossedFocusTimeMilestones(oldMinutes, newMinutes) {
  return Object.keys(FOCUS_TIME_MILESTONES)
    .map(Number)
    .filter(threshold => threshold > oldMinutes && threshold <= newMinutes);
}

// A user can have several tasks active at once (task slots), but a human can
// only actually focus on one at a time — without this, completing N tasks
// whose windows overlap the same real minutes pays out N× the reward for
// that time. Clips each other already-completed task's window to this task's
// own window, merges the overlapping clipped ranges (a task can be double-
// covered by more than one earlier completion), and returns how many of this
// task's own minutes weren't already claimed by something else.
// otherCompletedWindows: [{ start: Date, end: Date }] for this user's other
// SUCCESS tasks whose window overlaps taskStart..taskEnd — the caller filters
// to overlapping rows so this function doesn't need to touch the database.
function computeCreditableMinutes(taskStart, taskEnd, otherCompletedWindows) {
  const ownStartMs = taskStart.getTime();
  const ownEndMs   = taskEnd.getTime();

  const clipped = otherCompletedWindows
    .map(({ start, end }) => [
      Math.max(start.getTime(), ownStartMs),
      Math.min(end.getTime(),   ownEndMs),
    ])
    .filter(([start, end]) => end > start)
    .sort((windowA, windowB) => windowA[0] - windowB[0]);

  let coveredMs  = 0;
  let mergedEnd  = -Infinity;
  for (const [start, end] of clipped) {
    const effectiveStart = Math.max(start, mergedEnd);
    if (end > effectiveStart) coveredMs += end - effectiveStart;
    mergedEnd = Math.max(mergedEnd, end);
  }

  const creditableMs = Math.max(0, (ownEndMs - ownStartMs) - coveredMs);
  return Math.floor(creditableMs / 60000);
}

// What a session pays in XP and credits. The one place this is worked out: the
// completion route calls it with what really happened, and the running-session
// estimate calls it with what is expected to, so the number shown while a session
// runs and the number paid at the end can never come from two different formulas.
//
//   stakeXp   the stake x 1.5, scaled by how much of the session was credited
//   skillXp   the session's minutes x 50, scaled by the skill's level, prestige and
//             the 24 hour post-prestige boost, and by the Neural Clock multiplier
//             locked when the session started (prestige immunity applied on top)
//
// Nothing here reads the player's plan: FREE, PRO and ELITE are paid the same.
//
// skill is null when the task has no skill; otherwise
// { level, prestigeLevel, boostUntil }. completesAt is when the session is paid, which
// decides whether a boost is still running: now at completion, the deadline for an
// estimate.
function computeSessionReward({ stakeAmount, durationMinutes, creditableMinutes, skill, lockedNeuralMult, completesAt = new Date() }) {
  const creditRatio    = durationMinutes > 0 ? creditableMinutes / durationMinutes : 0;
  const stakeXp        = Math.floor(Math.floor(parseInt(stakeAmount || 0) * 1.5) * creditRatio);
  const sessionCredits = Math.floor((SESSION_CR_BY_DURATION[durationMinutes] ?? 0) * creditRatio);

  if (!skill) {
    return { stakeXp, skillXp: 0, totalXp: stakeXp, sessionCredits, appliedNeuralMult: null };
  }

  const levelMult    = 1 + (skill.level * 0.05);
  const baseSkillXp  = Math.floor(creditableMinutes * 50 * levelMult);
  const prestigeMult = 1 + ((skill.prestigeLevel || 0) * 0.10);
  const boostActive  = skill.boostUntil && new Date(skill.boostUntil) > completesAt;
  const boostMult    = boostActive ? 2.0 : 1.0;
  const appliedNeuralMult = resolveSessionNeuralMult(lockedNeuralMult, skill.prestigeLevel || 0);
  const skillXp      = Math.round(baseSkillXp * prestigeMult * boostMult * appliedNeuralMult);

  return { stakeXp, skillXp, totalXp: stakeXp + skillXp, sessionCredits, appliedNeuralMult };
}

module.exports = {
  computeSessionReward,
  STAKE_BY_DURATION, SESSION_CR_BY_DURATION, calculateStake, getNeuralMult, getLocalHour, resolveSessionNeuralMult, skillProgressFraction, applyPrestigeImmunity, applyRankXpMultiplier,
  REENGAGEMENT_THRESHOLD_DAYS, isEligibleForReengagementPush,
  TIER_MAX_TASKS, TIER_MAX_TEMPLATES, TIER_MAX_PAUSE_SECONDS, LOOT_DROP_CHANCE, COSMETICS_PRICES, CONSUMABLE_PRICES, STREAK_MILESTONES,
  calculateNeuralCost, getEffectiveAccountTier,
  SKILL_LEVEL_MILESTONES, crossedSkillLevelMilestones,
  FOCUS_TIME_MILESTONES, crossedFocusTimeMilestones,
  computeCreditableMinutes,
};
