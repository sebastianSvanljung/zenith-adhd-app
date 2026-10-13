// Bootstraps/updates the schema on startup. Guarded by require.main === module
// at the call site so requiring server.js as a module (tests) never touches
// the live database.
function runMigrations(pool) {
pool.query(`
  ALTER TABLE users
    ADD COLUMN IF NOT EXISTS streak_last_updated TIMESTAMPTZ DEFAULT NOW()
`).catch(() => {});

// Backfill NULLs left by the ADD COLUMN migration — set to yesterday so the
// next task completion counts toward the streak immediately.
pool.query(`
  UPDATE users SET streak_last_updated = NOW() - INTERVAL '1 day'
  WHERE streak_last_updated IS NULL
`).catch(() => {});

// Drop BW columns — bandwidth removed from product
pool.query(`ALTER TABLE users DROP COLUMN IF EXISTS current_bandwidth`).catch(() => {});
pool.query(`ALTER TABLE users DROP COLUMN IF EXISTS max_bandwidth`).catch(() => {});
pool.query(`ALTER TABLE users DROP COLUMN IF EXISTS bw_pulse_date`).catch(() => {});
pool.query(`ALTER TABLE tasks DROP COLUMN IF EXISTS staked_bw`).catch(() => {});
pool.query(`ALTER TABLE tasks DROP COLUMN IF EXISTS cognitive_load`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS purchased_cosmetics JSONB DEFAULT '[]'`).catch(() => {});

pool.query(`
  ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT false
`).catch(() => {});

// Achievement unlocks. Definitions live in achievements.js, not here — only the
// fact that a given user earned one is persisted. The composite primary key is
// what makes the ON CONFLICT in evaluateAchievements() safe against double-paying
// a reward when two session completions land at once.
pool.query(`
  CREATE TABLE IF NOT EXISTS user_achievements (
    user_id         INTEGER     NOT NULL,
    achievement_key TEXT        NOT NULL,
    unlocked_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, achievement_key)
  )
`).catch(() => {});

pool.query(`UPDATE users SET system_credits = 0 WHERE system_credits IS NULL`).catch(() => {});

pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS has_seen_onboarding BOOLEAN DEFAULT false`).catch(() => {});
pool.query(`ALTER TABLE user_skills ADD COLUMN IF NOT EXISTS prestige_boost_until TIMESTAMPTZ`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS first_task_completed BOOLEAN NOT NULL DEFAULT false`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_shield BOOLEAN DEFAULT false`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_in_grace BOOLEAN DEFAULT false`).catch(() => {});
pool.query(`
  CREATE TABLE IF NOT EXISTS streak_milestones (
    user_id   INTEGER NOT NULL,
    milestone INTEGER NOT NULL,
    claimed_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, milestone)
  )
`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT false`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_challenge_claimed_date DATE`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS ban_reason TEXT`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'UTC'`).catch(() => {});
// When the timezone last changed. Null means never, so a first real timezone is
// accepted at once; after that a change has to wait out the cooldown.
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone_changed_at TIMESTAMPTZ`).catch(() => {});
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS invite_code TEXT UNIQUE`).catch(() => {});

// Click count only, not attribution — the public /invite/:code landing page
// increments this on each load. Measures whether the link gets opened at
// all; whether an open becomes an install is a separate, harder question
// (deferred deep-linking) deliberately left for a later pass.
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS invite_link_clicks INTEGER NOT NULL DEFAULT 0`).catch(() => {});


pool.query(`UPDATE inventory SET rarity = 'Junk' WHERE name = 'Quick Start' AND rarity = 'Common'`).catch(() => {});

pool.query(`
  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER NOT NULL,
    endpoint   TEXT NOT NULL UNIQUE,
    subscription JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )
`).catch(() => {});

pool.query(`
  CREATE TABLE IF NOT EXISTS expo_push_tokens (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token      TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )
`).catch(() => {});

pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS halfway_ping_sent BOOLEAN DEFAULT false`).catch(() => {});

// credited_minutes: how many of a completed task's minutes actually earned
// reward, after deduplicating overlap with the user's other completed tasks'
// windows (see computeCreditableMinutes in lib/economy.js). Backfilling
// existing history as fully creditable — there's no way to retroactively
// determine real overlap for old data, and clawing back XP/credits/
// achievements people already legitimately have would be unfair. Only
// completions from here forward get the real deduplicated computation.
pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS credited_minutes INTEGER`).catch(() => {});
pool.query(`UPDATE tasks SET credited_minutes = duration_minutes WHERE status = 'SUCCESS' AND credited_minutes IS NULL`).catch(() => {});

pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS reengagement_push_sent BOOLEAN DEFAULT false`).catch(() => {});

// users.username already existed (Clerk-derived fallback: username, then
// full name, then email prefix, then raw Clerk ID — set at account creation,
// see routes/webhooks.js), but was never user-editable, never shown to other
// users, and had no uniqueness constraint. has_set_username is an explicit
// flag rather than inferring "did they choose this" from the value's shape,
// since an auto-derived name and a real chosen handle aren't reliably
// distinguishable after the fact. The unique index is best-effort like every
// other migration here — if legacy auto-derived rows already collide it
// simply won't apply, which is fine: the leaderboard only ever surfaces
// users who've gone through the explicit-set flow, and that endpoint
// enforces uniqueness itself as the real guarantee, not this index.
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS has_set_username BOOLEAN DEFAULT false`).catch(() => {});
pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique ON users (LOWER(username))`).catch(() => {});

// Friend requests for the weekly leaderboard — PENDING until the addressee
// accepts, so search-adding someone never exposes your stats to them without
// consent.
pool.query(`
  CREATE TABLE IF NOT EXISTS friendships (
    id SERIAL PRIMARY KEY,
    requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (requester_id, addressee_id)
  )
`).catch(() => {});

pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ`).catch(() => {});
pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS pause_seconds_used INTEGER DEFAULT 0`).catch(() => {});

// The Neural Clock multiplier in force when the session started, so it is
// locked in alongside the stake instead of being re-read from the clock at
// completion. NULL on sessions created before this column existed — those
// fall back to the completion-time multiplier, exactly as they used to.
pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS neural_mult NUMERIC(3,2)`).catch(() => {});

// How a finished session felt (1 = Locked in, 2 = Okay, 3 = Distracted) and an
// optional short note. Both NULL until the user answers, which they never have
// to. The CHECK is a backstop: migration errors are swallowed here, so the
// route validates the same range itself.
pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS reflection_rating SMALLINT CHECK (reflection_rating BETWEEN 1 AND 3)`).catch(() => {});
pool.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS reflection_note TEXT`).catch(() => {});

// Running lifetime total, incremented per session on completion — same
// pattern as total_xp, so a focus-time milestone check is an O(1) column
// read instead of re-summing the entire tasks table every completion.
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS total_focus_minutes INTEGER NOT NULL DEFAULT 0`).catch(() => {});

// One-time backfill for accounts that existed before this column did — only
// touches rows still at the default 0, so it's a harmless no-op for anyone
// already backfilled or already accumulating for real, and self-heals if the
// column was ever added without this running.
pool.query(`
  UPDATE users
  SET total_focus_minutes = COALESCE(
    (SELECT SUM(credited_minutes) FROM tasks WHERE tasks.user_id::text = users.id::text AND tasks.status = 'SUCCESS'),
    0
  )
  WHERE total_focus_minutes = 0
`).catch(() => {});

// Tracks which lifetime focus-time milestones (in minutes) a user has already
// claimed. See FOCUS_TIME_MILESTONES in lib/economy.js.
pool.query(`
  CREATE TABLE IF NOT EXISTS focus_time_milestones (
    user_id    INTEGER NOT NULL,
    minutes    INTEGER NOT NULL,
    claimed_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, minutes)
  )
`).catch(() => {});

// Tracks which per-skill level milestones (10/20/.../90) a user has already
// claimed. Once per skill per account, not reset by Prestige — see the note
// on SKILL_LEVEL_MILESTONES in lib/economy.js.
pool.query(`
  CREATE TABLE IF NOT EXISTS skill_level_milestones (
    user_id  INTEGER NOT NULL,
    skill_id INTEGER NOT NULL,
    level    INTEGER NOT NULL,
    claimed_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, skill_id, level)
  )
`).catch(() => {});

// Saved task presets (PRO+ feature) — lets a user re-use a task name/skill/
// duration combo instead of retyping it each session. Count-per-user is
// enforced in the route, not here; this table just stores them.
pool.query(`
  CREATE TABLE IF NOT EXISTS task_templates (
    id               SERIAL PRIMARY KEY,
    user_id          INTEGER NOT NULL,
    task_name        TEXT NOT NULL,
    skill_id         INTEGER,
    duration_minutes INTEGER NOT NULL,
    created_at       TIMESTAMPTZ DEFAULT NOW()
  )
`).catch(() => {});

// One row per user per week they won their friend circle's leaderboard —
// the UNIQUE constraint is what makes the payout cron safe to re-run
// (a restart mid-run, or an overlapping trigger, can never double-credit
// the same win twice). acknowledged_at is NULL until the mobile app has
// actually shown the win celebration — the cron fires unattended, so
// "acknowledged" has to be a separate signal from "awarded", checked the
// next time the app happens to be opened rather than at payout time.
pool.query(`
  CREATE TABLE IF NOT EXISTS leaderboard_rewards (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    week_start      DATE NOT NULL,
    credits_awarded INTEGER NOT NULL,
    active_days     INTEGER NOT NULL DEFAULT 0,
    awarded_at      TIMESTAMPTZ DEFAULT NOW(),
    acknowledged_at TIMESTAMPTZ,
    UNIQUE (user_id, week_start)
  )
`).catch(() => {});

// Focus Together scheduling — two friends agree on a time to each run their
// own session in parallel. Free for every tier; deliberately not a live-synced
// timer — each side starts a task through the existing
// POST /api/tasks flow, and creator_task_id/invitee_task_id record which real
// `tasks` row each side linked once the invite was accepted. skill_name and
// task_title are the shared assignment both sides start on; duration_minutes is
// the session length carried into that flow.
pool.query(`
  CREATE TABLE IF NOT EXISTS focus_together_sessions (
    id                 SERIAL PRIMARY KEY,
    creator_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invitee_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scheduled_at       TIMESTAMPTZ NOT NULL,
    duration_minutes   INTEGER NOT NULL,
    status             TEXT NOT NULL DEFAULT 'PENDING',
    creator_task_id    INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    invitee_task_id    INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    reminder_sent_at   TIMESTAMPTZ,
    start_ping_sent_at TIMESTAMPTZ,
    responded_at       TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    skill_name         TEXT,
    task_title         TEXT,
    reroll_count       INTEGER NOT NULL DEFAULT 0
  )
`).catch(() => {});

// The assignment (skill + task) is picked when the invite is accepted and is the
// same for both people. The columns are declared above for a fresh database and
// added here for one that already has the table. The queries aren't awaited in
// order, so either one may run first; IF NOT EXISTS makes both safe.
pool.query(`ALTER TABLE focus_together_sessions ADD COLUMN IF NOT EXISTS skill_name TEXT`).catch(() => {});
pool.query(`ALTER TABLE focus_together_sessions ADD COLUMN IF NOT EXISTS task_title TEXT`).catch(() => {});
pool.query(`ALTER TABLE focus_together_sessions ADD COLUMN IF NOT EXISTS reroll_count INTEGER NOT NULL DEFAULT 0`).catch(() => {});

// Drives the reminder/expiry cron's scan (status+time range) and the
// "list upcoming" queries (which pair, which status) without a table scan.
pool.query(`
  CREATE INDEX IF NOT EXISTS focus_together_sessions_cron_idx
  ON focus_together_sessions (status, scheduled_at)
`).catch(() => {});

pool.query(`
  CREATE INDEX IF NOT EXISTS focus_together_sessions_participants_idx
  ON focus_together_sessions (creator_id, invitee_id, status)
`).catch(() => {});
}

module.exports = { runMigrations };




