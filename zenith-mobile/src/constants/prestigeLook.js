// How the Prestige celebration looks and moves: the biggest moment in the app, one clear
// step above the level 99 card it follows. It opens as that card, a gold ring closes, and
// the disc turns over into a gold-rimmed seal on the loudest beat of the sound.
//
// Every time is in ms from the card opening. `igniteAt` is when the seal lands.
export const PRESTIGE_LOOK = {
  tint:    0.18,
  frame:   "double-corners",
  maxWidth: 360,

  // Phones shorter than this get the smaller stage.
  compactBelowHeight: 740,
  stage: {
    regular: { footprint: 160, height: 194, centreY: 94, glyph: 60, title: 32, gap: 8, topPadding: 36 },
    compact: { footprint: 128, height: 160, centreY: 82, glyph: 48, title: 28, gap: 6, topPadding: 24 },
  },

  sealDecoration: { innerRing: true, ticks: 48, longTickEvery: 4, outerRim: "gold", halo: "white", secondHalo: "gold" },
  rays:     { count: 33, opacity: 0.16 },
  sparkles: { count: 8, gold: true },
  bloom:    { size: 2.4, start: 0.12, peak: 0.8, rest: 0.28 },
  dip:      0.94,
  pop:      1.18,
  chargeMs: 810,
  igniteAt: 1210,
  finishedAt: 2410,
  // Sparks burst at the ignition and again 220 ms later.
  sparks: [
    { count: 12, distance: 130, at: 0,   pattern: "radial" },
    { count: 10, distance: 170, at: 220, pattern: "radial", offsetDegrees: 15 },
  ],

  at: {
    levelRoll: 710, flip: 970, secondRing: 1370, topWash: 1310, eyebrow: 1330, sheen: 1350,
    stars: 1360, starStagger: 90, title: 1370, corners: 1510, cornerStagger: 70,
    sub: 1530, bonus: 1670, immunity: 1790, credits: 1890, achievement: 2010, medallion: 2050, buttons: 2210,
  },

  // The sound is loudest 1.10 s into the file, so starting here puts that beat on the ignition.
  soundAt: 110,
  haptics: [
    { style: "light", at: 330 }, { style: "medium", at: 970 }, { style: "success", at: 1210 },
    { style: "heavy", at: 1340 }, { style: "medium", at: 1910 },
  ],
  // Under Reduce Motion the sound starts at once, so the same taps come this much earlier.
  reducedHapticLead: 110,
};
