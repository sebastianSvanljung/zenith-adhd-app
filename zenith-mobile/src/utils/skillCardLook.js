// How a skill card on Home looks, worked out from the skill itself.
//
// Plain functions with no React or app imports, CommonJS, so the backend's Jest can
// test every rule (see backend/tests/skillCardLook.test.js). The card only paints what
// this returns. That is also why the color is passed in: it comes from colors.js, which
// is an ES module this file can't load under Jest.
//
// A skill, as the server sends it: { skill_name, current_level, current_xp,
// prestige_level }. Every skill exists from day one at level 1 with 0 XP, so "never
// trained" can only be read from what it has earned.

const NEUTRAL_BORDER     = "rgba(255,255,255,0.07)";
const NEUTRAL_BACKGROUND = "rgba(0,0,0,0.22)";

// From this level the card gets a faint wash of its own skill color.
const TINT_FROM_LEVEL = 50;
const TINT_ALPHA      = "14";

// How visible the icon tile is on a skill that has never been trained.
const DIMMED_ICON_OPACITY = 0.4;

// Level 1, no XP, and never prestiged. A prestiged skill is back at level 1 with 0 XP
// too, but it earned its badge, so it is not "untrained".
function isUntrained(skill) {
  return (skill.current_level ?? 1) <= 1
    && (skill.current_xp ?? 0) === 0
    && (skill.prestige_level ?? 0) === 0;
}

/**
 * @param {{ skill: { current_level?: number, current_xp?: number, prestige_level?: number },
 *           skillColor?: string, fallbackColor: string, previewXP?: number }} input
 *   skillColor is undefined when the skill has no entry in SKILL_COLORS; the theme's
 *   fallbackColor is used instead. previewXP is what a running session is adding right now.
 */
function skillCardLook({ skill, skillColor, fallbackColor, previewXP = 0 }) {
  const color = skillColor ?? fallbackColor;

  // A first session on an untrained skill is already adding XP, so the card being
  // worked on should not look asleep.
  const isDimmed = isUntrained(skill) && previewXP === 0;
  const hasTint  = (skill.current_level ?? 1) >= TINT_FROM_LEVEL;

  return {
    color,
    isDimmed,
    borderColor:     NEUTRAL_BORDER,
    backgroundColor: hasTint ? color + TINT_ALPHA : NEUTRAL_BACKGROUND,
    iconOpacity:     isDimmed ? DIMMED_ICON_OPACITY : 1,
  };
}

module.exports = { skillCardLook, isUntrained, TINT_FROM_LEVEL };
