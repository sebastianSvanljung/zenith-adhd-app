export const SKILLS = [
  "Resolve", "Logic Flow", "Creativity", "Discipline",
  "Vitality", "Momentum", "Nutrition", "Logistics",
  "Presence", "Recovery", "Learning", "Environment",
];

// The skill used last time is remembered, so starting a session takes fewer decisions.
export const LAST_SKILL_KEY = "zenith_last_skill";
export const DEFAULT_SKILL  = "Resolve";

// What each skill actually covers, shown in MissionForm when a skill is
// selected — a real explanation of the category, not a bare comma-list of
// examples (that's what this used to be, and it didn't actually explain
// anything). Each entry is self-contained prose, not a fragment appended to
// a hardcoded "e.g." prefix, so they can vary in shape instead of all being
// forced into the same list format.
export const SKILL_INFO = {
  "Resolve":     "Doing the thing you've been avoiding — pushing through when the motivation just isn't there.",
  "Logic Flow":  "Untangling a problem: breaking it into steps, researching before deciding, thinking it through properly.",
  "Creativity":  "Making something — drawing, writing, designing, building, brainstorming.",
  "Discipline":  "Showing up for your own routine, even on the boring days. Waking up on time. Not skipping the habit.",
  "Vitality":    "Moving your body, in whatever form — a workout, a walk, a stretch, a game.",
  "Momentum":    "Chaining small wins back to back until they add up to something real.",
  "Nutrition":   "Feeding yourself properly — a real meal, enough water, a bit of prep ahead of time.",
  "Logistics":   "The errands and admin that keep everything else running: booking, packing, sorting your schedule.",
  "Presence":    "Actually being where you are — meditating, journalling, a walk with your phone left behind.",
  "Recovery":    "Real rest, not just stopping — sleeping on time, taking a proper break, letting yourself decompress.",
  "Learning":    "Putting in the reps — studying, reading, practising something until it sticks.",
  "Environment": "Taking care of the space around you — clearing your desk, tidying a room, clearing the clutter.",
};

// Vector icons, not plain glyphs — a real icon font always respects the `color`
// style, unlike some Unicode symbols which iOS silently renders as fixed-color
// emoji regardless of styling. Each entry names its icon family: nearly all come
// from Ionicons, but Ionicons has no broom, so ENVIRONMENT uses the one in
// MaterialCommunityIcons. Draw these through the SkillIcon component, which
// knows how to render either family.
export const SKILL_ICONS = {
  "RESOLVE":     { family: "ionicons", name: "flame-outline" },
  "LOGIC FLOW":  { family: "ionicons", name: "git-branch-outline" },
  "CREATIVITY":  { family: "ionicons", name: "color-palette-outline" },
  "DISCIPLINE":  { family: "ionicons", name: "alarm-outline" },
  "VITALITY":    { family: "ionicons", name: "barbell-outline" },
  "MOMENTUM":    { family: "ionicons", name: "rocket-outline" },
  "NUTRITION":   { family: "ionicons", name: "nutrition-outline" },
  "LOGISTICS":   { family: "ionicons", name: "briefcase-outline" },
  "PRESENCE":    { family: "ionicons", name: "leaf-outline" },
  "RECOVERY":    { family: "ionicons", name: "bed-outline" },
  "LEARNING":    { family: "ionicons", name: "book-outline" },
  "ENVIRONMENT": { family: "material", name: "broom" },
};

export const DURATIONS = [
  { mins: 5,   label: "5 Min"  },
  { mins: 10,  label: "10 Min" },
  { mins: 15,  label: "15 Min" },
  { mins: 20,  label: "20 Min" },
  { mins: 30,  label: "30 Min" },
  { mins: 45,  label: "45 Min" },
  { mins: 60,  label: "1 Hr"   },
  { mins: 90,  label: "90 Min" },
  { mins: 120, label: "2 Hr"   },
];
