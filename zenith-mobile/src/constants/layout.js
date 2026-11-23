export const RADIUS = {
  small:  8,
  medium: 12,
  large:  16,
};

export const SURFACE = {
  card:        "rgba(0,0,0,0.25)",
  readable:    "rgba(0,0,0,0.6)",
  // The session-complete ledger and the skill cards on Home. 12 points darker than
  // `readable` because at 60% the Logic Flow skill bar measured 2.97:1 against its
  // 3:1 minimum on the brightest sky; at 72% every element clears its bar.
  ceremony:    "rgba(0,0,0,0.72)",
  // The dimmed layer behind a celebration card. The deeper one is for Prestige.
  overlay:     "rgba(9,12,19,0.78)",
  overlayDeep: "rgba(9,12,19,0.88)",
  // Laid over the overlay to deepen it from 0.78 to 0.88.
  overlayDeepening: "rgba(9,12,19,0.4545)",
  cardBorder:  "rgba(255,255,255,0.06)",
  divider:     "rgba(255,255,255,0.06)",
  header:      "rgba(0,0,0,0.32)",
  inset:       "rgba(255,255,255,0.04)",
};

export const SPACING = {
  screenPadding: 16,
  cardPadding:   16,
  cardGap:       12,
};
