# Tamiro

A productivity app that turns focus sessions into a live progression system — XP, skills, loot drops, and streaks that compound the longer you stay consistent. Built for people who struggle to start and stay on task.

Live at [tamiroapp.org](https://tamiroapp.org) · Mobile on the App Store (Live 2026/08/27)

---

## Deep Focus

**Added for v1.9.0.** Deep Focus closes the apps you choose while a focus session runs, using Apple's Screen Time API. It is for people who sit down to do something and find themselves in another app a few minutes later. It is free on every tier.

- You choose which apps to close, and switch Deep Focus on when you start a session.
- They stay closed until you finish or the time is up, even if Tamiro itself is closed.
- Pausing opens them for as long as your pause time lasts, then closes them again.
- You can turn it off at any time, with no penalty.
- Tamiro never sees which apps you chose: iOS gives it only anonymous tokens.
- After a phone restart, the apps can stay closed until you open Tamiro.

---

## Stack

| Layer       | Technology                                                   |
|-------------|--------------------------------------------------------------|
| Mobile      | React Native 0.88 + Expo SDK 58 (bare workflow, native iOS project checked in) |
| Web         | React 19 + Vite                                              |
| Backend     | Node.js 22 + Express 5 + PostgreSQL 18                       |
| Auth        | Clerk (JWT, verified server-side on every protected route)   |
| Payments    | Apple IAP via RevenueCat only — no web/Stripe billing          |
| Native iOS  | Swift — WidgetKit widgets, ActivityKit Live Activities, Screen Time API (app blocking) |
| Push        | Expo push notifications (mobile) · Web Push (VAPID)          |
| Analytics   | PostHog (EU region), server-side events only                 |
| Email       | Resend                                                       |
| Hosting     | Railway (API + DB) + Vercel (web)                            |
| CI          | GitHub Actions: backend and mobile Jest, backend database tests on PostgreSQL 18, website build and lint, mobile typecheck |

---

## Architecture

```
zenith-mobile/        React Native client (Expo, bare workflow)
  ios/                Native iOS project, including the widget and Live Activity targets
  Widget-Extension/   Swift widget + Live Activity sources, synced into ios/ by a script
website-react/        Marketing/Main landing page.
backend/              Express REST API, PostgreSQL, and the scheduled jobs
```

The backend is a single Express service in front of PostgreSQL. All writes go through parameterised queries — no ORM, no query builder, full control over the SQL surface. Mobile and web clients talk to the same API; auth flows through Clerk JWTs validated server-side on every protected route. The backend also offers a Server-Sent Events stream for live presence and per-user updates, which neither client subscribes to today.

The economy is deliberately server-authoritative. XP, credits, loot rolls and streak state are all computed on the backend — the client submits a request to complete a session and receives the result. A modified client cannot alter a balance, because it never calculates one.

The TypeScript compiler also checks the app's JavaScript (`checkJs`), and CI fails on any type error. The mobile app has its own Jest suite (`jest-expo` and React Native Testing Library, in `zenith-mobile/__tests__`) for components and gestures. Pure helper functions are written as plain CommonJS so the backend's Jest can test them too, and CI runs both suites.

The backend has two kinds of tests. `npm test` replaces the database with a stand-in, so it is fast and runs offline. `npm run test:db` runs the flows where a mistake costs the most (account creation, onboarding, plan changes, session payout and the weekly recap) against a real PostgreSQL. CI starts a throwaway PostgreSQL 18 for it on every push. To run it yourself, set `TEST_DATABASE_URL` to a local database: the tests delete everything in it, and they refuse any address that is not on your own machine.

`GET /health` answers 200 when the server and database respond and 503 when the database does not. Railway calls it before switching to a new version, so a version that cannot answer never replaces the running one.

---

## Security design

- **Auth**: every protected route validates the Clerk JWT via the Clerk SDK. No custom JWT parsing.
- **IDOR**: user-scoped queries join on `external_id = req.auth.userId` rather than trusting any client-supplied identifier. Identity is read from the verified token, never the request body.
- **SQL injection**: parameterised queries throughout. No string interpolation into SQL.
- **Rate limiting**: eight independent limiters scoped by operation — global abuse guard, mutations, shop purchases, daily challenge claims, admin routes, payment session creation, subscription sync, and user/friend search — rather than one blanket limit, plus separate limits on the public contact and email-signup forms.
- **Idempotency**: the daily challenge claim uses `WHERE daily_challenge_claimed_date < CURRENT_DATE` as its update predicate, making a double claim impossible at the database level with no application lock. Scheduled notifications work the same way: the job flips a `*_sent_at` column in the same `UPDATE ... RETURNING` that selects the rows, so a second tick can never double-send.
- **Transactions**: session completion runs in a single transaction, with `SAVEPOINT` isolating streak-milestone processing so a failure there cannot roll back an already-earned session.
- **Clock trust**: every time-based rule is decided on the server's clock — whether a scheduled session has opened, the re-roll cut-off, the start lock, the Neural Clock hour. A session's deadline is fixed by the server when it starts, and completion is checked against it. The app counts down against an offset measured from the server's time, so a phone set minutes fast or slow can neither start early nor finish early.
- **Races**: starting a scheduled session locks the session row before anything is created, so a double tap or two devices cannot produce two staked sessions. The re-roll cap and cut-off are conditions of the same `UPDATE` that makes the change.
- **Client-reported values**: the timezone a phone reports decides which Neural Clock window a session starts in, so it must be a real zone the database understands, and it can change at most once every 24 hours. Anything the server can decide itself — a scheduled session's skill, its title, its stake — is never taken from the client.
- **Kill switch**: a native app cannot be patched over the air, so the riskiest new behaviour, starting a session automatically, can be switched off for every user from the server (`FOCUS_TOGETHER_AUTOSTART=false`) without a release.
- **Secrets**: no keys, tokens or database credentials are stored in the repository.
- **Webhooks**: the RevenueCat webhook checks a bearer secret before any payload is trusted.
- **Headers**: Helmet on the API; HSTS, nosniff, frame-deny, Referrer-Policy and Permissions-Policy on the web front end.
- **Analytics privacy**: events are emitted server-side, covering sign-up, finished onboarding, sessions, achievements and plan changes, and carry only numbers and short enums — duration, skill, rarity, tier. A guard rejects any property whose name suggests user-authored content, recurses into nested objects, and refuses strings over 64 characters on the assumption that free text is not an identifier. Task titles are the user's own words and never leave the server. Covered by tests.
- **Error tracking**: routed through PostHog. Backend failures are captured server-side via `captureException`; mobile and web report client-side errors to `/api/client-error`, which validates and truncates the message/stack before forwarding — the client never talks to PostHog directly. New and spiking errors raise alerts.
- **Deleting an account**: the database rows and the sign-in are removed, and the server then asks PostHog to delete that person's events. This needs `POSTHOG_PERSONAL_API_KEY` (limited to writing persons) and `POSTHOG_PROJECT_ID` on the server; without them the events are kept and a warning is logged. A PostHog failure never blocks the deletion: it is reported as an error so the data can be removed by hand.

---

## Core systems

### Session economy

A completed session pays XP plus a fixed credit reward by duration (5 min → 25 CR, 10 → 45, 15 → 60, 20 → 80, 30 → 120, 45 → 170, 60 → 220, 90 → 320, 120 → 420). Sessions have a flat 25% chance to drop loot, which pays credits by rarity: Junk 50, Uncommon 150, Rare 350, Epic 700, Legendary 1,500, Mythic 3,500. Drop odds are identical for every tier.

### Neural Clock

Rewards shift with time of day. A 12AM–5AM Red Zone halves rewards, an 8–11AM peak window pays ×1.25 XP, and a 10PM–midnight hyperfocus window pays ×1.5. This encodes a sleep-hygiene signal into the economy rather than treating time as decoration.

The hour that counts is the player's own local hour, from their stored timezone, and the multiplier is locked in when the session starts: a session that starts in one window pays that window's rate even if it finishes in another, so what you see at the start is what pays out. One exception: a prestiged skill is immune to Red Zone on its own XP specifically — the session's base reward still halves, but that skill's XP doesn't.

### Skill system

12 independent skills — Resolve, Logic Flow, Creativity, Discipline, Vitality, Momentum, Nutrition, Logistics, Presence, Recovery, Learning, Environment — each with its own XP bar from level 1 to 99, following `100 × level^1.6`. Any user can Prestige at 99, on any tier: the skill resets to level 1, permanently immune to that skill's own Red Zone penalty from then on, plus a stacking +10% XP multiplier. Prestige stacks, and pays a flat one-time credit reward — deliberately not scaling with prestige level, since the perk is the point, not the currency.

### Streak system

Consecutive days of completed sessions build a streak, which pays a flat credit bonus and unlocks milestone rewards at 7, 14, 30, 60 and 100 days. Missing a day resets it, judged by the player's own calendar date rather than a rolling 24 hours. Every tier earns a streak shield at 30 days, which absorbs one missed day; Free and PRO earn it back with another 30-day streak, while ELITE's replenishes automatically.

### Daily challenge

One rotating goal per day — sessions completed, minutes focused, or distinct skills trained — pays 25 to 150 credits depending on how hard it is. The claim re-derives the requirement from completed sessions on the server, so calling the endpoint directly cannot skip it.

### Loot and shop

Credits are spent in the shop on sky themes that change the entire visual backdrop, and on Streak Rescue (550 CR), which revives a broken streak to 1. Every theme is purchasable by every tier. The streak shield is not sold; it is earned at a 30-day streak (see Monetization).

Tapping a theme you don't own previews it live for ten seconds, and buying is a separate button in that preview, so credits are never spent by a stray tap, even on a theme you can already afford.

Loot is revealed on the same session-complete screen as the XP count-up and the skill bar filling: a gift box opens in the rarity's own color, and the rarer the drop, the longer the suspense and the bigger the celebration (sparks, haptic pulses, a louder and longer sound). The haptic pulses are placed on the loudest moments of each rarity's sound, so what you feel lands with what you hear; a Mythic starts its sound with the wait, so its loudest moment lands exactly on the flip.

### Level-ups and celebrations

The overall level has 12 ranks, from rank 1 (level 1) to Tamiro (level 100). Only the last rank has a name; the others are shown by their number. Every level-up plays one sequence: a ring fills round the disc while the level closes, then the disc snaps with a pop, a ring flying outward, sparks, a glow and the number rolling from the old level to the new, with haptics on those beats. A level inside a rank is a lively but contained step; reaching a new rank is clearly bigger (more rings, sparks and haptic taps, the rank title rising letter by letter, and a pip lighting on a row of 12). Each rank has its own look, defined in one table (`constants/rankLook.js`) with one new piece of art per rank, and gold appears only from rank 11 (level 90). A session that jumps several levels shows one card, from the level it started at, and counts as a new rank if it crossed a boundary.

A skill reaching level 99 gets its own card, in that skill's colour, that offers the Prestige confirmation without pushing it. Level-ups, the level 99 card and streak milestones go through one queue (`useCelebrationQueue`), so closing one can never cancel the next. Prestige has its own sound and is the only celebration with a full-screen flash. Every animation has a Reduce Motion version that fades instead, and the haptics and sound still run.

### Sound

The app has one signature, a four-note tune (D, A, F#, D) in a round mallet voice. Notifications play it, loot drops play it with more notes and a longer ring at each rarity, and Prestige plays the top of that ladder with a longer tail. Every push notification uses the app's own sound instead of the system default, set in a single place on the server (`lib/push.js`), and the wording of every push lives in one file (`lib/notificationCopy.js`) so it can be tested.

### Session reflection

After finishing a session, a skippable one-tap rating — Locked in, Okay, or Distracted — plus an optional private note saves with it, editable later from History. It never touches XP, credits, or loot, and asks once without nagging. The note is never sent as analytics.

### App Store review prompt

After a real positive moment — a lifetime focus-time milestone, reaching level 99 on a skill, or a rare (Epic+) loot drop — the app asks, through Apple's own native review sheet, never a custom one. Never on a user's first-ever session specifically, since loot is a guaranteed Epic then by design; a local 90-day cooldown keeps the app from re-asking the OS on every qualifying moment even though the OS itself already throttles how often anything actually shows.

### Achievements

26 earnable achievements across sessions, focus time, streaks, skills, time-of-day rhythm and collection (the 4 weekly-leaderboard ones are sealed while the leaderboard is off), evaluated server-side against lifetime stats when a session completes. Definitions live in code and are served by the API rather than stored in a table — adding one is a backend deploy, not an App Store release, and it avoids the schema-drift problem a definitions table creates.

The Awards screen shows what you have done, not a to-do list. Earned awards are lit medallions with the wording kept retroactive ("Completed 50 sessions"), and only the closest goals are suggested, so the screen never turns into a chore list, the most common reason this audience abandons an app. Every card also turns over to say how to earn that award, in plain imperative wording ("Complete 50 sessions"), which the server sends with each definition. Each award has its own glyph, and the medallion gets richer with rarity (inner ring, ticks, halo). The Peak and Hyperfocus awards wear their Neural Clock window's colour.

Evaluation runs inside the session-completion transaction but behind a `SAVEPOINT`, so a failure in a bonus system can never roll back the XP, credits and loot the session actually earned.

### Friends and leaderboard

**Paused as of 1.6.1** — hidden from the More menu and the Dashboard (not deleted; routes, cron and schema all still work exactly as described below). The real user count was too small for ranking against friends to mean anything, and a friendless account would trivially "win" an empty circle every week. Re-enable once there's an actual reason to.

Friends are added by username search or a personal invite code. The weekly leaderboard ranks you against your own friends rather than one global list, by active days in the week. When the week rolls over (Monday 00:05), whoever tops each circle earns 250 credits. Because "the winner" is a different set of people for every user, the ranking is computed in a single pass with `RANK()` over each user's circle instead of a query per user.

### Focus Together

**Paused as of 1.6.1**, same reason and same shape as the leaderboard above — hidden from the UI, nothing deleted, the reminder/scheduling cron below keeps running for whatever was already scheduled before the pause.

Friends can see who is focusing right now, live over Server-Sent Events, including which skill and how long they've been at it. Friends can also schedule sessions together. All of this is free on every tier.

Scheduling is a small state machine on the server: an invite is proposed, accepted, and then started.

- Accepting gives the session one random skill and a task that fits it, the same for both people. Either person can re-roll it, up to three times in total, until two minutes before the start.
- From fifteen minutes before, a card on the Dashboard counts down to the start, and both people get a reminder five minutes out.
- If the app is open in the foreground at the scheduled time, the session starts by itself. Otherwise the "it's time" push and the card's Begin button cover it.
- Ordinary sessions cannot be started in the last five minutes before a scheduled one, and starting a scheduled session is refused while another session is running.
- Each person's task is linked to the scheduled session, and once both have started, it completes. A partner who doesn't show gets a ten-minute grace window and then a neutral message, never a penalty.

### Insights

PRO+ users get their best focus hour, top skill this month and an activity heatmap: 30 days on PRO, 90 on ELITE, which also gets a full ranked breakdown of every skill. Everything is bucketed in the player's local time.

Once 10 sessions from the last 90 days are rated, Insights starts spotting patterns in how sessions feel — PRO sees a headline pattern (e.g. "your Locked in sessions tended to start in the mornings") once one clearly stands apart from the rest; ELITE also sees the raw per-bucket tallies for time of day, skill and session length. Before 10 ratings, or when nothing stands out yet, it says so plainly rather than forcing a claim.

### Invite path

A personal link (`tamiroapp.org/invite/{code}`) opens a public landing page for someone who doesn't have the app yet, reusing the same invite code the in-app friend-add flow already generates — no second code system. Sharing it pays nothing to the inviter: a reward for inviting reads as an affiliate link to a cold recipient, which works against the organic, word-of-mouth growth this app actually depends on pre-traction. Opens are counted server-side; whether an open becomes an install isn't tracked yet (that needs deferred deep-linking, a deliberate later pass).

### Notifications and scheduled jobs

Background jobs run on `node-cron` inside the API process, and reach people through Expo push or Web Push.

| Cadence       | Job                                                                                                    |
|---------------|--------------------------------------------------------------------------------------------------------|
| Every minute  | Focus Together: the reminder before a scheduled start, the "it's time" ping, and expiring stale invites |
| Every 5 min   | Session expiry: a halfway check-in on long sessions, a warning to collect a finished session, and a timeout |
| Hourly        | Streak reaper (shield-aware), a streak-at-risk nudge at 7 PM local time, the weekly summary, and a re-engagement push once per absence |
| Weekly        | Leaderboard rewards                                                                                    |

### Onboarding and release notes

Onboarding completion is stored on the account as well as the device, so it does not repeat after a reinstall or on a new phone. After an update, What's New lists every release the person has not seen yet, not only the latest.

### iOS widgets

A Lock Screen widget built with WidgetKit, and an ActivityKit Live Activity that tracks a running session on the Lock Screen and in the Dynamic Island, in the colour of the skill being trained. When the time is up it shows when the reward has to be collected by. Written in Swift as native extensions. The widget's skill icons are generated from the same glyph list the app draws from, and tests keep its colours and collection window equal to the app's and the server's.

### Solar backdrop

The background renders a live sky that transitions through dawn, day, golden hour, dusk and night against the device clock. Animation is restricted to `transform` and `opacity` — no filters, no canvas — to hold 60fps on low-end devices.

Because the sky changes colour through the day and with every theme, text has to be proven readable against it, not judged by eye. The standard is a calculated contrast of 4.5:1 across all 12 themes, the full day and every vertical position, including a bright sun disc directly behind the text. Text with nothing behind it sits on a soft glow (`SoftGlow` for short labels, `SoftScrim` for long lines), cards use `SURFACE.readable`, and buttons pair a solid accent fill with `COLORS.onAccent`. Accent-coloured text is not used on dark surfaces, since it fails on the darker themes. Every card on Home shares one see-through surface (`HOME_SURFACE`), with a small dark patch under coloured marks, and a test lays it over every theme's skies. This is applied to Home, the Shop and More so far.

---

## Monetization

| Tier  | Price     | History depth | Prestige | Streak shield | CSV export | Insights              | Saved templates | Pause per session |
|-------|-----------|---------------|----------|----------------|------------|------------------------|-----------------|-------------------|
| FREE  | —         | 7 days        | Yes      | Yes            | —          | —                      | 1               | 3 min             |
| PRO   | €4.99/mo  | 90 days       | Yes      | Yes            | Yes        | Yes, 30 days           | 5               | 8 min             |
| ELITE | €9.99/mo  | 1 year        | Yes      | Yes, instant   | Yes        | Yes, 90 days and full skill breakdown | Unlimited | 15 min |

CSV export covers the same period as History. Paying buys capacity and depth, never an outcome. Loot drop odds, rarity weights, cosmetics and Prestige are identical across every tier — a free account and an Elite account roll from the same table and hit the same ceiling. Prestige was PRO-gated at launch; it was reopened to every tier because gating a mastery reward behind a paywall put exactly the most engaged users — the ones who'd earned it — in front of a paywall at the worst possible moment to show them one.

The Streak Shield works the same way: every tier earns one identically, at a 30-day streak (`STREAK_MILESTONES[30].shieldUnlock` in `backend/lib/economy.js`, with no tier check in the grant itself), and it protects exactly one missed day before it needs to come back. The tier difference is only in how it comes back — Free and PRO re-earn it by reaching another 30-day streak, ELITE's replenishes the instant it's used. That re-grant used to be a real bug: the shield unlock rode on the same one-time-per-account record as the 30-day milestone's credits and loot, so Free/PRO could only ever get it once, period — fixed by checking the streak length directly instead of whether that milestone number had ever been claimed before.

Focus Together — live presence, skill and duration visibility, and scheduling — is free on every tier. It is a network feature: gating any of it would punish the paying user whenever their friend cannot join.

Achievements are open to every tier. They are evaluated server-side against lifetime stats, unlock on the same thresholds regardless of plan, pay no credits (recognition only), and are fully attainable on a free account — including "Second Ascent," which requires prestiging a skill.

---

© 2026 Tamiro. All rights reserved.
