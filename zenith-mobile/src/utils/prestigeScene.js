import { prestigePerks } from "./prestigePerks";
import { toRoman } from "./toRoman";

const LONGEST_ROMAN = 6;
const FIRST_PRESTIGE_ACHIEVEMENT = "prestige_1";

// The seal's font size by how many characters it has to hold, per stage size.
const SEAL_SIZES = {
  regular: { 1: 52, 2: 52, 3: 46, 4: 36, 5: 30, 6: 26, plain: 52 },
  compact: { 1: 44, 2: 44, 3: 38, 4: 30, 5: 26, 6: 24, plain: 44 },
};

/**
 * What the seal shows: a roman numeral while it is short enough to read, otherwise the
 * plain number (38 rather than XXXVIII).
 *
 * @param {number} level
 * @param {boolean} compact
 */
export function sealText(level, compact) {
  const sizes = SEAL_SIZES[compact ? "compact" : "regular"];
  const roman = toRoman(level);

  if (roman.length > LONGEST_ROMAN) return { text: String(level), fontSize: sizes.plain };
  return { text: roman, fontSize: sizes[roman.length] };
}

function spokenForm(text) {
  return text.replace(/\+(\d+)%/g, "plus $1 percent");
}

// One row however many were unlocked, with Second Ascent first when it is among them.
function achievementRow(achievements) {
  if (achievements.length === 0) return null;

  const shown = achievements.find(achievement => achievement.key === FIRST_PRESTIGE_ACHIEVEMENT) ?? achievements[0];
  const others = achievements.length - 1;

  return {
    key:      shown.key,
    category: shown.category,
    rarity:   shown.lootRarity ?? null,
    title:    shown.title,
    detail:   ["Achievement unlocked", shown.lootRarity].filter(Boolean).join(", "),
    more:     others > 0 ? `plus ${others} more in Achievements` : null,
  };
}

/**
 * Everything the Prestige celebration says, from what the server answered. A row is null
 * when the server paid nothing for it, so the screen can never claim more than was given.
 *
 * @param {{
 *   skillName: string, prestigeLevel?: number, creditReward?: number, redzoneImmunity?: boolean,
 *   achievements?: { key: string, title: string, category: string, lootRarity?: string | null }[],
 * }} prestige
 */
export function prestigeSceneFor({ skillName, prestigeLevel = 1, creditReward = 0, redzoneImmunity = false, achievements = [] }) {
  const level = prestigeLevel || 1;
  const perks = prestigePerks({ skillName, prestigeLevelBefore: level - 1, creditReward });
  const skill = perks.skill;

  const eyebrow = level === 1 ? "First prestige" : `Prestige ${level}`;
  const sub     = "Back to level 1. Everything else you earned stays";
  const bonus   = {
    percent: `+${perks.bonusAfter}%`,
    name:    `${skill} XP`,
    detail:  level === 1 ? "for good" : `up from +${perks.bonusBefore}%`,
  };
  const immunity    = redzoneImmunity ? { title: "Red Zone immunity", detail: `${skill} only, 12 AM to 5 AM` } : null;
  const credits     = creditReward > 0 ? `+${creditReward.toLocaleString("en-US")} credits` : null;
  const achievement = achievementRow(achievements);

  const announcement = [
    `${skill}, ${level === 1 ? "first prestige" : `prestige ${level}`}`,
    sub,
    spokenForm(`${bonus.percent} ${bonus.name}, ${bonus.detail}`).replace(/^plus/, "Plus"),
    immunity && `${immunity.title}, ${immunity.detail}`,
    credits && credits.replace(/^\+/, "Plus "),
    achievement && [`Achievement unlocked: ${achievement.title}`, achievement.rarity].filter(Boolean).join(", "),
    achievement?.more,
  ].filter(Boolean).join(". ") + ".";

  return { level, skill, eyebrow, sub, bonus, immunity, credits, achievement, announcement };
}
