// How each streak milestone looks and moves, keyed by the day it is reached. They
// share the rank-up's sequence (a ring fills round the disc, then everything snaps
// at once) and climb in the same way: each one is bigger than the one before.
//
//   ordinal        the milestone's place on the ladder of five, 1 to 5
//   footprint      the disc's whole size, in points
//   tint, frame    how much orange is mixed into the card, and its border
//   decoration     the disc's marks, as the ranks use them
//   rim, sheenStripe, rays, sparkles, underline   as in constants/rankLook.js
//   chargeMs, dip, pop   the ring's fill time, how far the disc dips, how far it pops
//   rings          the rings that fly out, as { scale, at } (ms after the snap)
//   sparks         bursts of rising sparks, as { count, distance, at }
//   bloom          the glow behind the disc: its size (times the footprint), peak and resting strength
//   haptics        taps in ms after the snap
//   flameShare     how big the flame badge on the disc's top edge is, as a share of the footprint
//   at             when each part arrives, in ms after the snap
//
// The five days are the ones the server pays milestones on.

const EMBERS = "rise";

export const MILESTONE_LOOK = {
  7: {
    flameShare: 0.26,
    ordinal: 1, title: "One week", sub: "Seven days in a row", footprint: 128, tint: 0.14, frame: "single",
    decoration: { innerRing: true, ticks: 12, outerRim: null, halo: null, secondHalo: null, longTickEvery: 0 },
    rim: "white", sheenStripe: false, rays: null, sparkles: null, underline: false, goldSparks: false,
    chargeMs: 520, dip: 0.98, pop: 1.08, rings: [{ scale: 1.5, at: 0 }],
    sparks: [{ count: 6, distance: 64, at: 0 }],
    bloom: { size: 1.8, peak: 0.35, rest: 0.14 },
    haptics: [{ style: "medium", at: 0 }, { style: "light", at: 110 }, { style: "success", at: 260 }],
    at: { credits: 440, drop: 520, shield: 700, sub: 320, button: 560 },
  },
  14: {
    flameShare: 0.28,
    ordinal: 2, title: "Two weeks", sub: "Fourteen days in a row", footprint: 132, tint: 0.16, frame: "bright",
    decoration: { innerRing: true, ticks: 24, outerRim: "white", halo: null, secondHalo: null, longTickEvery: 0 },
    rim: "white", sheenStripe: false, rays: null, sparkles: null, underline: false, goldSparks: false,
    chargeMs: 560, dip: 0.97, pop: 1.09, rings: [{ scale: 1.6, at: 0 }, { scale: 1.4, at: 140 }],
    sparks: [{ count: 8, distance: 72, at: 0 }],
    bloom: { size: 1.9, peak: 0.40, rest: 0.18 },
    haptics: [{ style: "medium", at: 0 }, { style: "medium", at: 110 }, { style: "success", at: 300 }],
    at: { credits: 440, drop: 520, shield: 700, sub: 320, button: 640 },
  },
  30: {
    flameShare: 0.3,
    ordinal: 3, title: "A whole month", sub: "Thirty days of showing up", footprint: 144, tint: 0.18, frame: "strong",
    decoration: { innerRing: true, ticks: 24, outerRim: "white", halo: "white", secondHalo: null, longTickEvery: 0 },
    rim: "light", sheenStripe: true, rays: { count: 9, opacity: 0.08 }, sparkles: null, underline: false, goldSparks: false,
    chargeMs: 640, dip: 0.96, pop: 1.11, rings: [{ scale: 1.7, at: 0 }, { scale: 1.5, at: 140 }],
    sparks: [{ count: 10, distance: 90, at: 0 }],
    bloom: { size: 2.0, peak: 0.50, rest: 0.22 },
    haptics: [{ style: "heavy", at: 0 }, { style: "light", at: 120 }, { style: "success", at: 420 }, { style: "medium", at: 720 }],
    at: { credits: 480, drop: 560, shield: 700, sub: 360, button: 820 },
  },
  60: {
    flameShare: 0.32,
    ordinal: 4, title: "Two months", sub: "Sixty days and counting", footprint: 148, tint: 0.20, frame: "double",
    decoration: { innerRing: true, ticks: 48, outerRim: "white", halo: "white", secondHalo: "white", longTickEvery: 4 },
    rim: "light", sheenStripe: true, rays: { count: 17, opacity: 0.12 }, sparkles: null, underline: false, goldSparks: false,
    chargeMs: 700, dip: 0.96, pop: 1.12, rings: [{ scale: 1.8, at: 0 }, { scale: 1.6, at: 130 }, { scale: 1.4, at: 260 }],
    sparks: [{ count: 12, distance: 100, at: 0 }],
    bloom: { size: 2.2, peak: 0.60, rest: 0.26 },
    haptics: [{ style: "heavy", at: 0 }, { style: "medium", at: 130 }, { style: "light", at: 260 }, { style: "success", at: 440 }],
    at: { credits: 480, drop: 560, shield: 700, sub: 360, button: 720 },
  },
  100: {
    flameShare: 0.34,
    ordinal: 5, title: "One hundred days", sub: "A hundred days of showing up", footprint: 152, tint: 0.22, frame: "double-corners",
    decoration: { innerRing: true, ticks: 48, outerRim: "gold", halo: "white", secondHalo: "white", longTickEvery: 4 },
    rim: "light", sheenStripe: true, rays: { count: 17, opacity: 0.14 }, sparkles: { count: 4, gold: true }, underline: true, goldSparks: true,
    chargeMs: 760, dip: 0.95, pop: 1.14, rings: [{ scale: 1.9, at: 0 }, { scale: 1.7, at: 130 }, { scale: 1.5, at: 260 }],
    sparks: [{ count: 8, distance: 110, at: 0 }, { count: 6, distance: 140, at: 240 }],
    bloom: { size: 2.4, peak: 0.70, rest: 0.30 },
    haptics: [
      { style: "heavy", at: 0 }, { style: "heavy", at: 140 }, { style: "medium", at: 280 },
      { style: "success", at: 440 }, { style: "heavy", at: 800 },
    ],
    at: { credits: 520, drop: 600, shield: 700, sub: 380, button: 760 },
  },
};

// Reaching day 30 again after a break pays no credits and no drop, only the shield back.
// It plays a lighter version of day 30.
export const SHIELD_BACK_LOOK = {
  ...MILESTONE_LOOK[30],
  title: "Shield is back", sub: "Day 30 again. Nicely done",
  chargeMs: 560, pop: 1.08, rings: [{ scale: 1.6, at: 0 }],
  sparks: [{ count: 6, distance: 64, at: 0 }],
  bloom: { size: 1.8, peak: 0.35, rest: 0.22 },
  haptics: [{ style: "medium", at: 0 }, { style: "light", at: 120 }, { style: "success", at: 300 }],
  at: { credits: 0, drop: 0, shield: 420, sub: 320, button: 540 },
};

export const MILESTONE_DAYS = Object.keys(MILESTONE_LOOK).map(Number).sort((first, second) => first - second);

export const STREAK_SPARK_PATTERN = EMBERS;
