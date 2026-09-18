---
name: ui-ux-review
description: Review a new or changed screen/component against Zenith's actual design system and established UI conventions before considering it done. Use whenever a new screen is built or an existing one is visually reworked.
---

Check the changed component(s) against what this app actually does elsewhere, not generic UI
heuristics. Read the relevant files directly rather than relying on memory of them — the design
system evolves.

## 1. Colors come from the shared palette
`src/constants/colors.js` exports `COLORS` (bg/surface/border/text/textMuted/accent/gold/red/green)
and `SKILL_COLORS` (one hex per skill, used for skill-specific accents everywhere: SessionScreen,
DoneOverlay, and mirrored in the iOS widget's Swift). A new component hardcoding a hex value
instead of importing from `colors.js` is the specific thing to flag — check for raw `#` literals
in the diff. If a skill is involved, it must use `SKILL_COLORS[skillName]`, not a fixed accent.

## 2. Fonts are deliberately mixed, not 100% Inter
`src/constants/fonts.js`: `FONTS.regular/semiBold/bold/black` (Inter, body/UI text) plus
`FONTS.mono/monoBold` (JetBrains Mono, for labels/IDs/data values/badges — anything that reads as
a stat or a code-like value). A new screen using Inter for everything, including numeric
badges/stats/IDs that read more like data than prose, is missing the mono treatment other screens
use for that exact purpose — flag it.

## 3. Copy shouldn't read as AI-generated
Vary punctuation across UI strings — not every line needs to end in a period, and not every list
needs uniform structure. This project has explicit standing feedback to avoid the "obviously
AI-coded" tell of relentlessly uniform copy formatting (see memory `feedback_avoid_ai_coded_look`
if present). Skim any new user-facing strings for this before calling copy done.

## 4. Reduce Motion is respected
Several existing components (`ContractCard`, `LeaderboardWinCinematic`, `LevelUpModal`,
`LoadingScreen`, `LootDisplay`, and others) check reduced-motion state before running an animation.
A new component with a non-trivial animation (a celebration, a transition, a particle effect) that
doesn't check the same accessibility signal is a regression against a feature this app has already
shipped and advertised in release notes (v1.0.0: "Reduce Motion support"). Grep the existing
components above for the actual hook/pattern in use and match it.

## 5. Skill cards show no raw XP numbers
This is a deliberate, already-settled design decision — skill cards show level + a progress bar,
never the underlying XP number. Don't propose adding XP numbers back to a skill card; if a new
screen needs to show skill progress, follow the same level+bar convention rather than inventing a
numeric display.

## 6. Contrast and text hierarchy on dark backgrounds
This app's whole surface is a dark solar/space theme (`COLORS.bg` = `#090c13`). When reviewing a
new screen, check that the most important element on it has the highest contrast/weight and
everything else is deliberately quieter — this app has previously shipped a widget with the
countdown (the one thing it exists to show) barely visible against a bar that also lost color as
time passed, which needed a full contrast/hierarchy redesign after the fact. Catch that class of
issue at review time instead: is there one clear focal point, or are several elements competing at
the same visual weight?

## 7. Monetization/tier gating
If the screen shows or hides content based on tier, run it through the **monetization-check**
skill's test before treating the gating logic as settled — don't design a UI around a tier split
that wouldn't survive that test.

## Output format

List only genuine deviations, each naming the file and which existing convention it breaks (cite
the file that shows the correct pattern). If the component already follows all of the above, say
so and stop — don't invent nitpicks to fill space.
