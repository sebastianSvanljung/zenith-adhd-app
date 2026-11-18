// The sign-in and sign-up card. One surface holds every piece of text on the
// screen, so nothing is ever read straight off the live sky behind it.

// How solid the card is. High on purpose, so the sky shows through it as little as
// possible while someone is typing; readability only improves as this goes up.
const PANEL_ALPHA = 0.95;

export const AUTH_PANEL = {
  // The card: indigo at the top deepening to violet at the bottom, the app icon's
  // own colours.
  top:    `rgba(26,18,69,${PANEL_ALPHA})`,
  bottom: `rgba(44,25,97,${PANEL_ALPHA})`,
  border: "rgba(93,107,179,0.4)",

  // Inputs and the secondary button. The 40% white border is what makes a field
  // visible: the old field's border measured 1.19:1 against its card, and 3:1 is the
  // minimum for an edge that marks an interactive control.
  fieldFill:   "rgba(255,255,255,0.08)",
  fieldBorder: "rgba(255,255,255,0.4)",
  placeholder: "rgba(255,255,255,0.65)",
  textSoft:    "rgba(255,255,255,0.8)",
  textStrong:  "rgba(255,255,255,0.9)",
};
