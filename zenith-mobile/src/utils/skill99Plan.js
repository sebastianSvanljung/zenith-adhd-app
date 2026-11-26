import { prestigePerks } from "./prestigePerks";

const SUB_LINE = "Prestige sends it back to level 1. Everything else you earned stays";

// VoiceOver reads "+10%" poorly, so the spoken line writes it out.
function spokenForm(text) {
  return text.replace(/\+(\d+)%/g, "plus $1 percent");
}

function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// One line saying what the next prestige of this skill pays. The numbers come from
// prestigePerks, the same source the confirmation sheet reads.
function perksLineFor(perks) {
  const credits = perks.rows.find(row => row.key === "credits").line;

  if (perks.isFirstForSkill) {
    return `${perks.rows[0].line}, Red Zone immunity and ${credits}`;
  }
  return `${perks.skill} XP bonus +${perks.bonusBefore}% to +${perks.bonusAfter}%, and ${credits}`;
}

/**
 * Everything the "skill at level 99" card says. `prestigeLevelBefore` is how many times
 * this skill has been prestiged, or null when that isn't known, in which case no perks are
 * stated. Without a skill name there is nothing to prestige, so the card only reports.
 *
 * @param {{ skillName: string | null, prestigeLevelBefore: number | null, rankLevel?: number | null }} input
 */
export function skill99PlanFor({ skillName, prestigeLevelBefore, rankLevel = null }) {
  const canPrestige = Boolean(skillName);
  const knowsPerks  = canPrestige && prestigeLevelBefore !== null;
  const perks       = knowsPerks ? prestigePerks({ skillName, prestigeLevelBefore }) : null;

  const title     = perks ? perks.skill : skillName ?? "A skill";
  const eyebrow   = prestigeLevelBefore > 0 ? "Mastered again" : "Mastered";
  const perksLine = perks ? perksLineFor(perks) : null;
  const rankLine  = rankLevel ? `Rank level ${rankLevel} as well` : null;

  const announcement = [
    eyebrow,
    `${title}, level 99`,
    SUB_LINE,
    perksLine && capitalise(spokenForm(perksLine)),
    rankLine,
  ].filter(Boolean).join(". ") + ".";

  return { canPrestige, eyebrow, title, sub: SUB_LINE, perksLine, rankLine, announcement };
}
