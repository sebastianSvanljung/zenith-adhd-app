export const RADIUS = {
  small:  8,
  medium: 12,
  large:  16,
};

export const SURFACE = {
  card:        "rgba(0,0,0,0.25)",
  readable:    "rgba(0,0,0,0.6)",
  // The session-complete ledger and notifications. 12 points darker than
  // `readable` because at 60% the Logic Flow skill bar measured 2.97:1 against its
  // 3:1 minimum on the brightest sky; at 72% every element clears its bar.
  ceremony:    "rgba(0,0,0,0.72)",
  // The dimmed layer behind a celebration card. The deeper one is for Prestige.
  overlay:     "rgba(11,6,32,0.78)",
  overlayDeep: "rgba(11,6,32,0.88)",
  // Laid over the overlay to deepen it from 0.78 to 0.88.
  overlayDeepening: "rgba(11,6,32,0.4545)",
  cardBorder:  "rgba(255,255,255,0.06)",
  divider:     "rgba(255,255,255,0.06)",
  header:      "rgba(0,0,0,0.32)",
  inset:       "rgba(255,255,255,0.04)",
};

// One surface for every card on Home: the app's card colour, see-through enough for the sky
// to colour it. Below 0.61 some text stops passing on a pale sky, so keep the margin.
export const HOME_SURFACE = {
  strength:  0.64,
  skillTint: 0.24,
  // A small dark patch under a coloured mark, so the card around it can stay see-through.
  seat:      "rgba(3,7,18,0.72)",
  border:    "rgba(255,255,255,0.14)",
  radius:    14,
};

export const SKILL_CARD = {
  emptyTrackLine: "rgba(255,255,255,0.4)",
  readyBorder:    "rgba(255,255,255,0.4)",
  minHeight:      68,
  tile:           44,
  radius:         14,
};

export const SPACING = {
  screenPadding: 16,
  cardPadding:   16,
  cardGap:       12,
};
