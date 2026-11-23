import { MILESTONE_LOOK, SHIELD_BACK_LOOK, MILESTONE_DAYS } from "../constants/milestoneLook";

const CHARGE_STARTS_AT_MS = 160;

// The look for a day: its own, or the biggest one below it for a day the app has no
// look for yet, so a milestone the server adds later still shows something.
function lookFor(days) {
  const reached = MILESTONE_DAYS.filter(day => day <= days);
  return MILESTONE_LOOK[reached.length ? reached[reached.length - 1] : MILESTONE_DAYS[0]];
}

/**
 * Everything the streak milestone card needs for one milestone from the server:
 * { days, credits_earned, loot: { rarity, credits_earned } | null, shield_unlocked }.
 * The rows come from what was really paid, and a day that pays only the shield back
 * plays the lighter "Shield is back" version.
 *
 * @param {{ days: number, credits_earned: number, loot: { rarity: string, credits_earned: number } | null, shield_unlocked: boolean }} milestone
 */
export function milestonePlanFor(milestone) {
  const isShieldBack = milestone.shield_unlocked && !(milestone.credits_earned > 0) && !milestone.loot;
  const look         = isShieldBack ? SHIELD_BACK_LOOK : lookFor(milestone.days);

  const rows = [];
  if (milestone.credits_earned > 0) rows.push({ key: "credits", label: "Credits", value: milestone.credits_earned, at: look.at.credits });
  if (milestone.loot)               rows.push({ key: "drop", label: `${milestone.loot.rarity} drop`, value: milestone.loot.credits_earned, at: look.at.drop });
  if (milestone.shield_unlocked)    rows.push({ key: "shield", label: "Streak Shield", detail: "Covers one missed day", at: look.at.shield });

  const eyebrow = isShieldBack ? null : `Milestone ${look.ordinal} of ${MILESTONE_DAYS.length}`;
  const spoken  = rows.map(row => {
    if (row.detail)         return `${row.label}, ${row.detail}`;
    if (row.key === "drop") return `${row.label}, ${row.value} credits`;
    return `${row.value} credits`;
  });

  return {
    look, rows, isShieldBack,
    days:      milestone.days,
    snapAtMs:  CHARGE_STARTS_AT_MS + look.chargeMs,
    eyebrow,
    title:     look.title,
    sub:       look.sub,
    announcement: [eyebrow, look.title, look.sub, ...spoken].filter(Boolean).join(". ") + ".",
  };
}
