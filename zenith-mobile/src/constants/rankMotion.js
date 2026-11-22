// How the rank-up card moves, for each of the 12 ranks, keyed by the level the
// rank starts at (the same keys as RANK_LOOK).
//
// Every level-up runs one sequence: the card arrives, a ring fills round the disc
// over `chargeMs`, then it snaps (disc pop, ring flight, sparks, glow, number roll)
// all at once. A level inside a rank is a "step" and uses its band. Reaching a
// new rank uses the rank's own row and is clearly bigger: more rings, sparks and
// taps, plus the rank name, the pip pop and that rank's own piece of art.
//
// Haptic styles are "light", "medium", "heavy" and "success"; `at` is in ms from
// the snap and may be negative (before it). A ring is { scale, at, durationMs }.

const STEP_RING_MS = 520;
const RANK_RING_MS = 600;

export const STEP_BANDS = {
  L1: { chargeMs: 420, ringScale: 1.35, sparks: { count: 4, distance: 48 }, bloom: { size: 1.6, peak: 0.25 }, pop: 1.06, haptics: [{ style: "light", at: 0 },  { style: "light", at: 110 }] },
  L2: { chargeMs: 460, ringScale: 1.45, sparks: { count: 4, distance: 56 }, bloom: { size: 1.7, peak: 0.30 }, pop: 1.07, haptics: [{ style: "medium", at: 0 }, { style: "light", at: 110 }] },
  L3: { chargeMs: 500, ringScale: 1.50, sparks: { count: 5, distance: 64 }, bloom: { size: 1.8, peak: 0.35 }, pop: 1.08, haptics: [{ style: "medium", at: 0 }, { style: "light", at: 110 }] },
  L4: { chargeMs: 540, ringScale: 1.60, sparks: { count: 6, distance: 72 }, bloom: { size: 1.9, peak: 0.40 }, pop: 1.09, haptics: [{ style: "medium", at: 0 }, { style: "medium", at: 110 }] },
};

function rings(...scalesAndDelays) {
  return scalesAndDelays.map(([scale, at, durationMs = RANK_RING_MS]) => ({ scale, at, durationMs }));
}

export const STEP_RING = { durationMs: STEP_RING_MS };

export const RANK_MOTION = {
  1: { band: "L1", stepSparks: "drift", stepPop: 1.04, newRank: null },
  5: {
    band: "L1", stepSparks: "fan",
    newRank: {
      chargeMs: 560, pop: 1.12, rings: rings([1.7, 0], [1.4, 140]),
      sparks: [{ count: 8, distance: 80, pattern: "fan", at: 0 }],
      bloom: { size: 2.0, peak: 0.50 },
      haptics: [{ style: "medium", at: 0 }, { style: "light", at: 110 }, { style: "success", at: 260 }],
    },
  },
  10: {
    band: "L1", stepSparks: "radial",
    newRank: {
      chargeMs: 560, pop: 1.12, rings: rings([1.6, 0], [1.6, 180], [1.6, 360]),
      sparks: [{ count: 8, distance: 80, pattern: "radial", at: 0 }],
      bloom: { size: 2.0, peak: 0.55 },
      haptics: [{ style: "medium", at: 0 }, { style: "light", at: 180 }, { style: "light", at: 360 }],
    },
  },
  15: {
    band: "L2", stepSparks: "fall",
    newRank: {
      chargeMs: 600, pop: 1.12, rings: rings([1.6, 0, 700], [1.6, 150, 700]),
      sparks: [{ count: 8, distance: 70, pattern: "fall", at: 0 }],
      bloom: { size: 2.1, peak: 0.55 },
      haptics: [{ style: "heavy", at: 0 }, { style: "light", at: 120 }, { style: "success", at: 300 }],
    },
  },
  20: {
    band: "L2", stepSparks: "streak",
    newRank: {
      chargeMs: 600, pop: 1.13, rings: rings([1.7, 0], [1.7, 140]),
      sparks: [{ count: 10, distance: 90, pattern: "streak", at: 0 }],
      bloom: { size: 2.2, peak: 0.55 },
      haptics: [{ style: "medium", at: 0 }, { style: "medium", at: 90 }, { style: "success", at: 260 }],
    },
  },
  30: {
    band: "L2", stepSparks: "shard",
    newRank: {
      chargeMs: 640, pop: 1.13, rings: rings([1.8, 0, 380], [1.8, 120, 380]),
      sparks: [{ count: 10, distance: 96, pattern: "shard", at: 0 }],
      bloom: { size: 2.2, peak: 0.60 },
      haptics: [{ style: "medium", at: 0 }, { style: "medium", at: 90 }, { style: "success", at: 420 }],
    },
  },
  40: {
    band: "L3", stepSparks: "radial",
    newRank: {
      chargeMs: 720, pop: 1.14, rings: rings([1.7, 0], [1.5, 130], [1.3, 260]),
      sparks: [{ count: 10, distance: 100, pattern: "radial", at: 0 }],
      bloom: { size: 2.3, peak: 0.65 },
      haptics: [{ style: "light", at: -90 }, { style: "heavy", at: 0 }, { style: "light", at: 100 }, { style: "success", at: 420 }],
    },
  },
  50: {
    band: "L3", stepSparks: "radial",
    newRank: {
      chargeMs: 680, pop: 1.14, rings: rings([1.7, 0], [1.5, 130], [1.3, 260]),
      sparks: [{ count: 12, distance: 105, pattern: "radial", at: 0 }],
      bloom: { size: 2.3, peak: 0.70 },
      haptics: [{ style: "medium", at: 0 }, { style: "medium", at: 90 }, { style: "medium", at: 180 }, { style: "success", at: 420 }],
    },
  },
  60: {
    band: "L3", stepSparks: "radial",
    newRank: {
      chargeMs: 700, pop: 1.14, rings: rings([1.8, 0], [1.8, 150]),
      sparks: [{ count: 12, distance: 110, pattern: "radial", at: 0 }],
      bloom: { size: 2.4, peak: 0.72 },
      haptics: [{ style: "heavy", at: 0 }, { style: "light", at: 235 }, { style: "light", at: 470 }, { style: "success", at: 700 }],
    },
  },
  75: {
    band: "L4", stepSparks: "radial",
    newRank: {
      chargeMs: 720, pop: 1.15, rings: rings([1.9, 0], [1.9, 150], [1.9, 300]),
      sparks: [{ count: 12, distance: 115, pattern: "radial", at: 0 }],
      bloom: { size: 2.5, peak: 0.80 },
      haptics: [{ style: "heavy", at: 0 }, { style: "heavy", at: 150 }, { style: "medium", at: 300 }, { style: "success", at: 420 }],
    },
  },
  90: {
    band: "L4", stepSparks: "rise",
    newRank: {
      chargeMs: 760, pop: 1.15, rings: rings([1.8, 0], [1.8, 140], [1.8, 280]),
      sparks: [{ count: 14, distance: 120, pattern: "rise", at: 0 }],
      bloom: { size: 2.5, peak: 0.85 },
      haptics: [{ style: "light", at: 0 }, { style: "medium", at: 120 }, { style: "heavy", at: 240 }, { style: "success", at: 420 }],
    },
  },
  100: {
    band: "L4", stepSparks: "radial",
    newRank: {
      chargeMs: 800, pop: 1.16, rings: rings([2.0, 0], [2.0, 130], [2.0, 260], [2.0, 390]),
      sparks: [
        { count: 8, distance: 120, pattern: "radial", at: 0 },
        { count: 6, distance: 150, pattern: "radial", at: 260, offsetDegrees: 22.5 },
      ],
      bloom: { size: 2.6, peak: 0.90 },
      haptics: [
        { style: "heavy", at: 0 }, { style: "medium", at: 120 }, { style: "light", at: 240 },
        { style: "success", at: 420 }, { style: "heavy", at: 780 },
      ],
    },
  },
};
