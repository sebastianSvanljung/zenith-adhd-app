// How a skill card on Home looks, worked out from the skill itself.
//
// Plain functions with no React or app imports, CommonJS, so the backend's Jest can
// test every rule (see backend/tests/skillCardLook.test.js). The card only paints what
// this returns. That is also why the color is passed in: it comes from colors.js, which
// is an ES module this file can't load under Jest.
//
// A skill, as the server sends it: { skill_name, current_level, current_xp,
// prestige_level, prestige_boost_until }. Every skill exists from day one at level 1 with 0 XP, so "never
// trained" can only be read from what it has earned.

const NEUTRAL_BORDER     = "rgba(255,255,255,0.07)";
const NEUTRAL_BACKGROUND = "rgba(0,0,0,0.22)";

// From this level the card gets a faint wash of its own skill color.
const TINT_FROM_LEVEL = 50;
const TINT_ALPHA      = "14";

// How visible the icon tile is on a skill that has never been trained.
const DIMMED_ICON_OPACITY = 0.4;

// At this level a skill can be prestiged, and its card says so loudly: a solid icon
// tile and a border in the skill's own color.
const READY_LEVEL         = 99;
const READY_BORDER_WIDTH  = 1.5;
const NEUTRAL_BORDER_WIDTH = 1;
// While a prestige's Double XP is running, the border carries the skill color at about 66 percent.
const BOOSTED_BORDER_ALPHA = "a8";

// When a prestige's Double XP ends, as a time in ms, or null if it has ended or never began.
function boostEndsAt(boostUntil, nowMs) {
  if (!boostUntil) return null;
  const endsAt = Date.parse(boostUntil);
  return Number.isFinite(endsAt) && endsAt > nowMs ? endsAt : null;
}

function twoDigits(value) {
  return String(value).padStart(2, "0");
}

/**
 * The words for when the boost ends, in the phone's own time: "until 14:20" the same day,
 * "until tomorrow 09:10" after midnight. Worked out when the card is drawn, so it is
 * never a ticking clock.
 *
 * @param {number} endsAtMs
 * @param {number} nowMs
 */
function boostEndLabel(endsAtMs, nowMs) {
  const ends  = new Date(endsAtMs);
  const today = new Date(nowMs);
  const time  = `${twoDigits(ends.getHours())}:${twoDigits(ends.getMinutes())}`;
  const sameDay = ends.getFullYear() === today.getFullYear() && ends.getMonth() === today.getMonth() && ends.getDate() === today.getDate();
  return sameDay ? `until ${time}` : `until tomorrow ${time}`;
}

// Level 1, no XP, and never prestiged. A prestiged skill is back at level 1 with 0 XP
// too, but it earned its badge, so it is not "untrained".
function isUntrained(skill) {
  return (skill.current_level ?? 1) <= 1
    && (skill.current_xp ?? 0) === 0
    && (skill.prestige_level ?? 0) === 0;
}

/**
 * @param {{ skill: { current_level?: number, current_xp?: number, prestige_level?: number, prestige_boost_until?: string | null },
 *           skillColor?: string, fallbackColor: string, previewXP?: number, nowMs?: number }} input
 *   skillColor is undefined when the skill has no entry in SKILL_COLORS; the theme's
 *   fallbackColor is used instead. previewXP is what a running session is adding right now.
 *   nowMs is the current time, which only decides whether a prestige's boost is still running.
 */
function skillCardLook({ skill, skillColor, fallbackColor, previewXP = 0, nowMs = Date.now() }) {
  const color = skillColor ?? fallbackColor;

  // A first session on an untrained skill is already adding XP, so the card being
  // worked on should not look asleep.
  const isDimmed    = isUntrained(skill) && previewXP === 0;
  const isReady     = (skill.current_level ?? 1) >= READY_LEVEL;
  const prestige    = skill.prestige_level ?? 0;
  const isPrestiged = prestige > 0;
  const endsAt      = boostEndsAt(skill.prestige_boost_until, nowMs);
  // A prestiged skill keeps its wash even back at level 1: it earned it.
  const hasTint     = (skill.current_level ?? 1) >= TINT_FROM_LEVEL || isPrestiged;

  let borderColor = NEUTRAL_BORDER;
  if (isReady)        borderColor = color;
  else if (endsAt)    borderColor = color + BOOSTED_BORDER_ALPHA;

  return {
    color,
    isDimmed,
    isReady,
    isPrestiged,
    prestigeLevel:   prestige,
    boostEndsAt:     endsAt,
    borderColor,
    borderWidth:     isReady ? READY_BORDER_WIDTH : NEUTRAL_BORDER_WIDTH,
    backgroundColor: hasTint ? color + TINT_ALPHA : NEUTRAL_BACKGROUND,
    iconOpacity:     isDimmed ? DIMMED_ICON_OPACITY : 1,
  };
}

// Colors this app already uses with a specific, established meaning elsewhere —
// red for errors/destructive actions, gold for the ELITE tier badge. A skill
// whose own color lands too close to either of those would make a skill-colored
// Prestige button misread as "this is broken" or "this is a paid feature".
// Compared by hue rather than raw RGB distance, because RGB distance doesn't
// track how a color actually reads — it flagged Discipline's orange as close
// to gold too, which it isn't perceptually. By hue, Resolve's red is an exact
// match to COLORS.red (0 degrees apart) and Recovery's gold-ish yellow is a
// near-exact match to COLORS.gold (4.7 degrees apart); Discipline's orange,
// the next-closest skill either way, sits over 3x further out (16.2 degrees),
// which is a real, distinguishable orange rather than a near-miss.
const RESERVED_HUES    = [0, 43.3]; // hue of COLORS.red (#ef4444), COLORS.gold (#fbbf24)
const RESERVED_HUE_GAP = 15;

function hexHue(hex) {
  const red = parseInt(hex.slice(1, 3), 16) / 255;
  const green = parseInt(hex.slice(3, 5), 16) / 255;
  const blue = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(red, green, blue), min = Math.min(red, green, blue);
  if (max === min) return 0; // grey has no hue; can't collide with a saturated reserved color
  const delta = max - min;
  let hue;
  switch (max) {
    case red: hue = (green - blue) / delta + (green < blue ? 6 : 0); break;
    case green: hue = (blue - red) / delta + 2; break;
    default: hue = (red - green) / delta + 4;
  }
  return hue * 60;
}

function hueDistance(hueA, hueB) {
  const diff = Math.abs(hueA - hueB);
  return Math.min(diff, 360 - diff);
}

// What the Prestige button specifically should be colored — usually the
// skill's own color (color), but falling back to the theme's accent for the
// rare skill whose color collides with an already-meaningful one. The icon
// tile and progress bar keep using `color` directly; this is only for the
// one UI element where "looks like an error" or "looks paywalled" would
// actually mislead someone.
function prestigeButtonColor(color, fallbackColor) {
  const hue = hexHue(color);
  const collides = RESERVED_HUES.some(reserved => hueDistance(hue, reserved) < RESERVED_HUE_GAP);
  return collides ? fallbackColor : color;
}

module.exports = { skillCardLook, isUntrained, TINT_FROM_LEVEL, READY_LEVEL, prestigeButtonColor, boostEndLabel };
