---
name: monetization-check
description: Apply Zenith's tier-gating test to a proposed feature or change before building it, to decide what's Free vs PRO vs ELITE. Use whenever a new feature is proposed, or an existing feature's tier boundaries are being changed.
---

Run the user's proposed feature through this test, out loud, before proposing any tier split. Do
not skip straight to "here's how we'd gate it" — the test exists specifically to catch features
that look gateable but shouldn't be.

## The test

> Does gating this punish an achievement someone already earned, or does it fragment a feature
> that depends on who else shows up? If yes to either — it stays free, and the paid layer sits
> *around* the feature, not *inside* it.

Two failure modes this catches:

- **Achievement-punishing**: gating something a user already earned through play (e.g. Prestige —
  a level-99 mastery reset — was PRO-only at launch and got reopened because gating it punished the
  most engaged users at their proudest moment).
- **Network fragmentation**: a leaderboard, body-doubling/presence, Focus Together, or anything
  social is worth less to a *paying* user too if their friends are excluded on a lower tier —
  gating participation actively hurts the people who paid. Participation stays free; what's
  sellable is a layer on top (a badge, deeper trend detail on your own data), never who's visible
  or how the shared mechanic works.

## Underlying principle

Paying buys **comfort and capacity**. It never buys **outcomes**. A FREE user and an ELITE user
doing the same session should earn the same XP and the same quality of rewards (identical loot
odds across all rarities) — ELITE gets more room to operate in (task slots, history depth, export,
templates), not better rolls. FREE users need genuine, uncapped-feeling progression, or they churn
and don't come back.

Don't over-correct into "everything should be free" either — capacity/comfort dials (task slots,
history depth, Streak Shield, CSV export, templates) are legitimate, necessary paid differentiation.
The test exists to catch the achievement/network cases specifically, not to argue against gating in
general.

## How to run the check

1. Ask what the feature actually does and who it affects if gated (just the payer, or also people
   around them — friends, leaderboard peers, session partners).
2. Apply the two-clause test above explicitly.
3. If it fails the test (must stay free): propose what the *sellable layer around it* could be
   instead — a cosmetic, a deeper personal-only view of the data, priority/comfort — not access
   itself.
4. If it passes (fine to gate): propose it as a capacity/comfort dial (a number that scales by
   tier) rather than a hard on/off wall, when that shape fits.
5. Remind the user to check/update **The Fairness Line** claude.ai artifact — that artifact, not
   this file, is the live source of truth for the current Free/PRO/ELITE bucket breakdown. This
   skill encodes the durable *test*; it deliberately doesn't hardcode the current bucket list,
   since that list changes every time a feature ships and would go stale here.
