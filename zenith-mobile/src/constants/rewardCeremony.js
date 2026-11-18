import { CREDITS_ICON } from "./currency";

// The numbers and words behind the session-complete screen, kept out of the
// components so they can be tested without rendering anything and tuned in one
// place. The screen answers to three independent dials rather than one "how
// exciting was that" score: how long the session was (this file), what dropped
// (DropReveal's rarity ladder), and which milestones landed (the ledger rows).

// ── Dial one: session length ─────────────────────────────────────────────────
// A longer session earns more time, more light and a firmer tap, never extra
// effects. Listed heaviest first, so the first tier a session qualifies for is
// the right one. `washPeak` is how bright the skill-colour sky wash gets,
// `ringGrowth` how far the release ring expands, `countMs` how long the XP
// number takes to count up.
//
// The wash starts at 0.20, not lower: at 0.10 it was invisible on the screen
// (checked on a real phone), and a wash you cannot see is not a wash. 0.30 is
// the ceiling, the strongest value the readability audit measured under the ledger.
export const WEIGHT_TIERS = [
  { minMinutes: 120, countMs: 800, washPeak: 0.30, ringGrowth: 3.0, landingHaptic: "medium" },
  { minMinutes: 60,  countMs: 650, washPeak: 0.28, ringGrowth: 3.0, landingHaptic: "medium" },
  { minMinutes: 15,  countMs: 500, washPeak: 0.24, ringGrowth: 2.6, landingHaptic: "light"  },
  { minMinutes: 0,   countMs: 400, washPeak: 0.20, ringGrowth: 2.0, landingHaptic: "light"  },
];

const LIGHTEST_TIER = WEIGHT_TIERS[WEIGHT_TIERS.length - 1];
const HEAVIEST_TIER = WEIGHT_TIERS[0];

// A first-ever session always gets the heaviest tier, even a 5-minute one: the
// server guarantees it an Epic drop, and for someone who struggles to start this
// is the most important screen in the product. It outranks the Red Zone, whose
// light tier exists so a halved reward doesn't look like a punishment, and that
// is no reason to dim somebody's very first win.
export function weightTierFor(minutes, { isRedzone = false, isFirstSession = false } = {}) {
  if (isFirstSession) return HEAVIEST_TIER;
  if (isRedzone) return LIGHTEST_TIER;
  return WEIGHT_TIERS.find(tier => minutes >= tier.minMinutes) ?? LIGHTEST_TIER;
}

// ── The beats' timings ───────────────────────────────────────────────────────
export const CEREMONY_TIMING = {
  runningFadeMs:   220,   // the timer screen fading away at 0:00
  washRiseMs:      900,   // the skill colour rising from the bottom edge
  washStartAt:     0.05,  // the wash starts barely there, so it can be seen rising
  arrivalStepMs:   90,    // gap between each item of the arrival stagger
  chargeFloorMs:   450,   // the least time "Counting..." shows, so the build always reads
  bloomIdle:       0.16,  // the glow behind the ring while it waits to be tapped
  bloomCharged:    0.30,  // and once it has been tapped
  releaseRingMs:   600,
  ledgerRowMs:     220,
  ledgerStaggerMs: 80,
  staggeredRows:   4,     // rows past the fourth arrive together with it
};

// ── Words ────────────────────────────────────────────────────────────────────
// One quiet line under the title that says what the person just did, scaled to
// how long they stayed with it. It is the only place the duration appears on the
// waiting screen, so every version except the first-ever session must state the
// real number of minutes (a test checks this).
//
// TODO(human): this is a draft of the app's voice. Rewrite the four sentences in
// your own words; keep them short, warm, and free of any guilt or pressure. The
// length cut-offs below and the "carries the real minutes" rule are tested; the
// rest of the wording is not.
export function recognitionLine(minutes, isFirstSession = false) {
  if (isFirstSession) return "First one done. That was the hard part";
  if (minutes >= 45)  return `${minutes} minutes. You stayed with it`;
  if (minutes >= 15)  return `${minutes} minutes, start to finish`;
  return `${minutes} minutes, and it counts`;
}

// ── The ledger ───────────────────────────────────────────────────────────────
// Everything the session earned, as plain rows the ledger panel prints one after
// another. Built from the server's answer rather than guessed on the phone, so
// it can only show what was really paid out.
//
// A row is { key, label, value } for a plain line, { key, kind: "skill" } for the
// skill bar, or the same as a plain line plus `detail` for an achievement.
function formatHours(totalMinutes) {
  const hours = totalMinutes / 60;
  return Number.isInteger(hours) ? `${hours}H` : `${totalMinutes}M`;
}

export function buildLedgerRows(result) {
  const rows = [];

  if (result.skill_progress) rows.push({ key: "skill", kind: "skill" });

  if (result.credits_earned > 0) {
    rows.push({ key: "credits", label: "CREDITS", value: `${CREDITS_ICON} +${result.credits_earned}` });
  }

  // The server adds the streak by one only on the first completion of a calendar
  // day, so the bonus doubles as the "first session today" signal.
  if (result.streak_bonus > 0) {
    const streakDay = result.user?.streak;
    rows.push({
      key:   "streak",
      label: streakDay ? `DAY ${streakDay} · FIRST OF THE DAY` : "FIRST OF THE DAY",
      value: `${CREDITS_ICON} +${result.streak_bonus}`,
    });
  }

  if (result.comeback_bonus > 0) {
    rows.push({ key: "comeback", label: "WELCOME BACK", value: `${CREDITS_ICON} +${result.comeback_bonus}` });
  }

  if (result.skill_milestone_credits > 0) {
    rows.push({ key: "level-milestone", label: "LEVEL MILESTONE", value: `${CREDITS_ICON} +${result.skill_milestone_credits}` });
  }

  // A lifetime-focus milestone pays credits plus a guaranteed loot drop, and both
  // land in the balance, so the row shows the total the player actually received.
  for (const milestone of result.focus_milestones ?? []) {
    const total = (milestone.credits_earned ?? 0) + (milestone.loot?.credits_earned ?? 0);
    rows.push({
      key:   `focus-${milestone.minutes}`,
      label: `${formatHours(milestone.minutes)} FOCUSED`,
      value: `${CREDITS_ICON} +${total}`,
    });
  }

  for (const achievement of result.achievements_unlocked ?? []) {
    rows.push({
      key:    `achievement-${achievement.key}`,
      label:  "ACHIEVEMENT UNLOCKED",
      detail: achievement.title,
      value:  achievement.credits > 0 ? `${CREDITS_ICON} +${achievement.credits}` : null,
    });
  }

  return rows;
}

// The sentence a screen reader says once when the result lands, so someone who
// can't watch the count still hears what they earned.
export function spokenSummary(result, skillName) {
  const parts = ["Session complete", `${result.reward} XP`];
  if (result.credits_earned > 0) parts.push(`${result.credits_earned} credits`);
  const level = result.skill_progress?.level_after;
  if (level) parts.push(`${skillName} level ${level}`);
  return parts.join(". ");
}
