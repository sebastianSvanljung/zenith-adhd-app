// How the "skill at level 99" card looks and moves. It sits between the day 100 streak
// milestone and the Prestige cinematic, and has no gold: gold is kept for the cinematic.
//
// The names match constants/milestoneLook.js. Times in `at` and `haptics` are in ms after
// the snap, the moment the ring closes round the disc.
export const SKILL_MASTERED_LOOK = {
  footprint: 148,
  tint:      0.18,
  frame:     "double",
  decoration: { innerRing: true, ticks: 48, longTickEvery: 4, outerRim: "white", halo: "white", secondHalo: "white" },
  rays:      { count: 17, opacity: 0.12 },
  chargeMs:  840,
  dip:       0.95,
  pop:       1.14,
  rings:     [{ scale: 1.8, at: 0 }, { scale: 1.6, at: 130 }, { scale: 1.4, at: 260 }],
  sparks: [
    { count: 10, distance: 100, at: 0,   pattern: "radial" },
    { count: 6,  distance: 130, at: 240, pattern: "radial", offsetDegrees: 22.5 },
  ],
  bloom:   { size: 2.4, peak: 0.6, rest: 0.24 },
  haptics: [{ style: "heavy", at: 0 }, { style: "medium", at: 120 }, { style: "light", at: 240 }, { style: "success", at: 420 }],
  at:      { eyebrow: 80, title: 120, sheen: 140, sub: 320, perks: 440, rank: 520, primary: 620, secondary: 700 },
};
