export const SKILLS = [
  "Resolve", "Logic Flow", "Creativity", "Discipline",
  "Vitality", "Momentum", "Nutrition", "Logistics",
  "Presence", "Recovery", "Learning", "Environment",
];

// The skill used last time is remembered, so starting a session takes fewer decisions.
export const LAST_SKILL_KEY = "zenith_last_skill";
export const DEFAULT_SKILL  = "Resolve";

// Short examples shown in MissionForm when a skill is selected
export const SKILL_INFO = {
  "Resolve":     "A task you've been avoiding, pushing through frustration, finishing when drained",
  "Logic Flow":  "Solving a tricky problem, breaking tasks into steps, researching before deciding",
  "Creativity":  "Drawing, writing, designing, brainstorming, building something",
  "Discipline":  "Sticking to a routine, waking up on time, not skipping a habit",
  "Vitality":    "Working out, going for a walk, stretching, playing a sport",
  "Momentum":    "Knocking out a few small tasks back to back!",
  "Nutrition":   "Cooking a meal, drinking enough water, meal prepping",
  "Logistics":   "Booking an appointment, packing a bag, sorting your schedule",
  "Presence":    "Meditating, journalling, a walk without your phone",
  "Recovery":    "Sleeping on time, taking a proper break, decompressing",
  "Learning":    "Studying, reading, practising a skill, taking a course",
  "Environment": "Cleaning your desk, organising your room, decluttering",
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
  { mins: 15,  label: "15 Min" },
  { mins: 30,  label: "30 Min" },
  { mins: 60,  label: "1 Hr"   },
  { mins: 90,  label: "90 Min" },
  { mins: 120, label: "2 Hr"   },
];
