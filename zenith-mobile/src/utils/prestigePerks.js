import { toRoman } from "./toRoman";
import { PRESTIGE_CREDIT_REWARD } from "./prestigeReward";

// What one prestige of a skill gives, as the lines the confirmation sheet, the cinematic
// and the screen reader all read. One function, so none of them can disagree.
//
// What the server really does (routes/subscription.js and lib/economy.js):
//   - the skill goes back to level 1 and 0 XP; nothing else resets
//   - Double XP for that skill for 24 hours after every prestige
//   - a stacking +10 percent XP bonus for that skill, per prestige
//   - Red Zone immunity for that skill, given on its first prestige only
//   - 3,500 credits every time
//   - "Second Ascent" on the first prestige of any skill, once

const XP_BONUS_PER_PRESTIGE = 10;

function titleCase(name) {
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}

function formatCredits(amount) {
  return amount.toLocaleString("en-US");
}

/**
 * @param {{ skillName: string, prestigeLevelBefore: number, hasEverPrestiged?: boolean, creditReward?: number }} input
 *   prestigeLevelBefore is the skill's prestige count before this one; hasEverPrestiged is
 *   whether any skill has been prestiged yet (it decides whether Second Ascent is on offer).
 * @returns {{ skill: string, numeral: string, isFirstForSkill: boolean, rows: { key: string, icon: string | null, line: string, detail: string }[], announcement: string }}
 */
export function prestigePerks({ skillName, prestigeLevelBefore, hasEverPrestiged = true, creditReward = PRESTIGE_CREDIT_REWARD }) {
  const skill           = titleCase(skillName);
  const isFirstForSkill = prestigeLevelBefore === 0;
  const numeral         = toRoman(prestigeLevelBefore + 1);
  const bonusBefore     = prestigeLevelBefore * XP_BONUS_PER_PRESTIGE;
  const bonusAfter      = bonusBefore + XP_BONUS_PER_PRESTIGE;

  const rows = [
    { key: "double", icon: "flash", line: `Double ${skill} XP`, detail: "for 24 hours" },
    isFirstForSkill
      ? { key: "bonus", icon: "trending-up", line: `+${XP_BONUS_PER_PRESTIGE}% ${skill} XP`, detail: "for good. It stacks with each prestige" }
      : { key: "bonus", icon: "trending-up", line: `Your ${skill} bonus rises`, detail: `from +${bonusBefore}% to +${bonusAfter}%` },
  ];

  if (isFirstForSkill) {
    rows.push({ key: "immunity", icon: "moon", line: "Red Zone immunity", detail: `${skill} only. The 12 AM to 5 AM penalty never halves its XP` });
  }

  rows.push({ key: "credits", icon: null, line: `${formatCredits(creditReward)} credits`, detail: "paid with every prestige" });

  if (!hasEverPrestiged) {
    rows.push({ key: "achievement", icon: "arrow-up-circle", line: "Second Ascent", detail: "your first prestige, an Epic award" });
  }

  const announcement = [
    `Prestige ${numeral}`,
    skill,
    "Back to level 1. Everything you earned stays",
    ...rows.map(row => `${row.line}, ${row.detail}`),
  ].join(". ") + ".";

  return { skill, numeral, isFirstForSkill, rows, announcement };
}
