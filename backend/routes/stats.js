const express = require("express");
const pool = require("../lib/db.js");
const { requireAuth } = require("../lib/auth.js");
const {
  FOCUS_TIME_MILESTONES, TIER_HISTORY_DAYS, TIER_INSIGHTS_DAYS, PATTERN_DAYS, USUAL_START_MIN_SESSIONS, HISTORY_ROW_LIMIT,
} = require("../lib/economy.js");
const { buildPatterns } = require("../lib/reflectionPatterns.js");
const { captureException } = require("../analytics.js");

const router = express.Router();

// ── Elevation Chart — 7-day focus stats ────────────────────────────────────
router.get("/api/stats/elevation", requireAuth, async (req, res) => {
  const clerk_id = req.auth.userId;

  try {
    const elevRes = await pool.query(
      `SELECT
         date_series.day::date                            AS date,
         TO_CHAR(date_series.day, 'Dy')                    AS day,
         COALESCE(SUM(tasks.duration_minutes)::int, 0)     AS minutes
       FROM generate_series(
         CURRENT_DATE - INTERVAL '6 days',
         CURRENT_DATE,
         INTERVAL '1 day'
       ) AS date_series(day)
       LEFT JOIN tasks ON (
         tasks.completed_at::date = date_series.day::date
         AND tasks.user_id::text  = (SELECT id::text FROM users WHERE external_id = $1)
         AND tasks.status         = 'SUCCESS'
       )
       GROUP BY date_series.day
       ORDER BY date_series.day ASC`,
      [clerk_id],
    );
    res.json(elevRes.rows);
  } catch (err) {
    console.error("ELEVATION_FETCH_ERROR:", err.message);
    captureException(err, clerk_id, { context: "route_stats_elevation" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ── Summit History — recent completed sessions ──────────────────────────────
router.get("/api/stats/summit-history", requireAuth, async (req, res) => {
  const clerk_id = req.auth.userId;
  const { limit = 12 } = req.query;

  try {
    const tierRes = await pool.query(
      "SELECT COALESCE(account_tier, 0) AS account_tier FROM users WHERE external_id = $1",
      [clerk_id],
    );
    const accountTier = tierRes.rows[0]?.account_tier ?? 0;

    const historyDays = TIER_HISTORY_DAYS[Math.min(accountTier, 2)];
    const safeLimit = Math.min(parseInt(limit) || 12, HISTORY_ROW_LIMIT);

    const summitRes = await pool.query(
      `SELECT
         tasks.id,
         tasks.duration_minutes::int                    AS minutes,
         TO_CHAR(tasks.completed_at, 'Mon DD')          AS label,
         COALESCE(tasks.title, 'Mission')               AS title,
         COALESCE(skills.name, '')                      AS skill_name,
         tasks.completed_at,
         tasks.reflection_rating,
         tasks.reflection_note
       FROM tasks
       JOIN users ON users.id::text = tasks.user_id::text
       LEFT JOIN skills ON skills.id = tasks.skill_id
       WHERE users.external_id = $1
         AND tasks.status       = 'SUCCESS'
         AND tasks.completed_at IS NOT NULL
         AND tasks.completed_at >= NOW() - ($3::int * INTERVAL '1 day')
         AND tasks.duration_minutes BETWEEN 1 AND 180
       ORDER BY tasks.completed_at DESC
       LIMIT $2`,
      [clerk_id, safeLimit, historyDays],
    );
    res.json(summitRes.rows.reverse());
  } catch (err) {
    console.error("SUMMIT_HISTORY_ERROR:", err.message);
    captureException(err, clerk_id, { context: "route_stats_summit_history" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ── Weekly Recap — this week's sessions/minutes/top skill, PRO+ gets a trend ──

router.get("/api/stats/weekly-recap", requireAuth, async (req, res) => {
  const clerk_id = req.auth.userId;
  try {
    const userRes = await pool.query(
      "SELECT id, COALESCE(account_tier, 0) AS account_tier, COALESCE(timezone, 'UTC') AS timezone FROM users WHERE external_id = $1",
      [clerk_id],
    );
    if (!userRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const { id: userId, account_tier: accountTier, timezone } = userRes.rows[0];

    const thisWeekRes = await pool.query(
      `SELECT
         COUNT(tasks.id)::int                          AS session_count,
         COALESCE(SUM(tasks.duration_minutes), 0)::int AS total_minutes,
         top_skill.name                                AS top_skill
       FROM tasks
       LEFT JOIN LATERAL (
         SELECT skills.name
         FROM tasks AS recent_tasks
         JOIN skills ON skills.id = recent_tasks.skill_id
         WHERE recent_tasks.user_id = $1::text
           AND (recent_tasks.completed_at AT TIME ZONE $2) >= (NOW() AT TIME ZONE $2) - INTERVAL '7 days'
           AND recent_tasks.status = 'SUCCESS'
           AND recent_tasks.skill_id IS NOT NULL
         GROUP BY skills.name
         ORDER BY COUNT(recent_tasks.id) DESC
         LIMIT 1
       ) top_skill ON true
       WHERE tasks.user_id = $1::text
         AND (tasks.completed_at AT TIME ZONE $2) >= (NOW() AT TIME ZONE $2) - INTERVAL '7 days'
         AND tasks.status = 'SUCCESS'
       GROUP BY top_skill.name`,
      [String(userId), timezone],
    );
    const thisWeek = thisWeekRes.rows[0] ?? { session_count: 0, total_minutes: 0, top_skill: null };

    // PRO sees the past month, ELITE a full quarter, in step with the Insights window.
    let trend = null;
    if (accountTier >= 1) {
      const weekCount = accountTier >= 2 ? 12 : 4;
      const trendRes = await pool.query(
        `SELECT
           week_series.week_start::date                   AS week_start,
           COUNT(tasks.id)::int                            AS session_count,
           COALESCE(SUM(tasks.duration_minutes), 0)::int   AS total_minutes
         FROM generate_series(
           date_trunc('week', (NOW() AT TIME ZONE $3)) - (($2::int - 1) * INTERVAL '1 week'),
           date_trunc('week', (NOW() AT TIME ZONE $3)),
           INTERVAL '1 week'
         ) AS week_series(week_start)
         LEFT JOIN tasks ON (
           (tasks.completed_at AT TIME ZONE $3) >= week_series.week_start
           AND (tasks.completed_at AT TIME ZONE $3) < week_series.week_start + INTERVAL '1 week'
           AND tasks.user_id = $1::text
           AND tasks.status = 'SUCCESS'
         )
         GROUP BY week_series.week_start
         ORDER BY week_series.week_start ASC`,
        [String(userId), weekCount, timezone],
      );
      trend = trendRes.rows;
    }

    res.json({ thisWeek, trend });
  } catch (err) {
    console.error("WEEKLY_RECAP_ERROR:", err.message);
    captureException(err, clerk_id, { context: "route_stats_weekly_recap" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ── Session history CSV export — PRO/ELITE only ───────────────────────────────
router.get("/api/stats/export-csv", requireAuth, async (req, res) => {
  const clerk_id = req.auth.userId;
  try {
    const tierRes = await pool.query(
      "SELECT COALESCE(account_tier, 0) AS account_tier FROM users WHERE external_id = $1",
      [clerk_id],
    );
    const accountTier = tierRes.rows[0]?.account_tier ?? 0;
    if (accountTier < 1) {
      return res.status(403).json({ error: "UPGRADE_REQUIRED", message: "CSV export requires PRO." });
    }

    const exportRes = await pool.query(
      `SELECT
         TO_CHAR(tasks.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS date,
         COALESCE(tasks.title, 'Mission')                                    AS title,
         COALESCE(skills.name, '')                                           AS skill,
         tasks.duration_minutes::int                                         AS duration_minutes,
         tasks.stake_amount::int                                             AS xp_earned
       FROM tasks
       JOIN users ON users.id::text = tasks.user_id::text
       LEFT JOIN skills ON skills.id = tasks.skill_id
       WHERE users.external_id = $1
         AND tasks.status       = 'SUCCESS'
         AND tasks.completed_at IS NOT NULL
         AND tasks.completed_at >= NOW() - ($2::int * INTERVAL '1 day')
       ORDER BY tasks.completed_at DESC
       LIMIT $3`,
      [clerk_id, TIER_HISTORY_DAYS[Math.min(accountTier, 2)], HISTORY_ROW_LIMIT],
    );

    const header = "date,title,skill,duration_minutes,xp_earned\n";
    const rows   = exportRes.rows.map(row =>
      `${row.date},"${String(row.title).replace(/"/g, '""')}",${row.skill},${row.duration_minutes},${row.xp_earned}`
    ).join("\n");

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=\"tamiro-sessions.csv\"");
    res.send(header + rows);
  } catch (err) {
    console.error("CSV_EXPORT_ERROR:", err.message);
    captureException(err, clerk_id, { context: "route_stats_export_csv" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ── Insights — best hour, top skill, activity heatmap — PRO/ELITE only ─────────
// best_hour is about the user's own pattern, not the shared Neural Clock, so it
// must be extracted in the user's local time (users.timezone) or the number is
// meaningless to them — unlike PEAK_HOURS/HYPERFOCUS_HOURS in achievementService.js,
// which are correct to leave in server/UTC time since that clock is deliberately
// shared by every user, not personal.
router.get("/api/stats/insights", requireAuth, async (req, res) => {
  const clerk_id = req.auth.userId;
  try {
    const userRes = await pool.query(
      "SELECT id, COALESCE(account_tier, 0) AS account_tier, COALESCE(timezone, 'UTC') AS timezone, COALESCE(total_focus_minutes, 0) AS total_focus_minutes FROM users WHERE external_id = $1",
      [clerk_id],
    );
    if (!userRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const { id: userId, account_tier: accountTier, timezone, total_focus_minutes: totalFocusMinutes } = userRes.rows[0];

    if (accountTier < 1) {
      return res.status(403).json({ error: "UPGRADE_REQUIRED", message: "Insights requires PRO or ELITE." });
    }

    // ELITE sees the full ranked breakdown behind top_skill_this_month; PRO
    // only sees the #1 entry. Same month window as that stat, so the
    // breakdown reads as "here's the whole ranking behind that one number,"
    // not a different, disconnected stat.
    const isElite = accountTier >= 2;

    const [summaryRes, heatmapRes, skillBreakdownRes, focusMilestonesRes, ratedSessionsRes] = await Promise.all([
      pool.query(
        `SELECT
           (SELECT EXTRACT(HOUR FROM completed_at AT TIME ZONE $2)::int AS hour
              FROM tasks
              WHERE user_id::text = $1::text AND status = 'SUCCESS' AND credited_minutes > 0
              GROUP BY hour
              ORDER BY COUNT(*) DESC
              LIMIT 1)                                   AS best_hour,
           (SELECT EXTRACT(HOUR FROM (completed_at - make_interval(mins => credited_minutes::int)) AT TIME ZONE $2)::int AS hour
              FROM tasks
              WHERE user_id::text = $1::text AND status = 'SUCCESS' AND credited_minutes > 0 AND completed_at IS NOT NULL
              GROUP BY hour
              ORDER BY COUNT(*) DESC, hour
              LIMIT 1)                                   AS usual_start_hour,
           (SELECT COUNT(*)::int
              FROM tasks
              WHERE user_id::text = $1::text AND status = 'SUCCESS' AND credited_minutes > 0 AND completed_at IS NOT NULL)
                                                         AS timed_sessions,
           (SELECT skills.name
              FROM tasks
              JOIN skills ON skills.id = tasks.skill_id
              WHERE tasks.user_id::text = $1::text AND tasks.status = 'SUCCESS'
                AND tasks.completed_at >= date_trunc('month', NOW())
              GROUP BY skills.name
              ORDER BY SUM(tasks.credited_minutes) DESC
              LIMIT 1)                                   AS top_skill_this_month`,
        [String(userId), timezone],
      ),
      // The window ends on the player's own today. daily_stats rows are keyed by the
      // player's own calendar day too (tasks.js), so both sides of the join agree; a
      // UTC series would drop today's row for a few hours a day.
      // daily_stats only gets a row on days with a completed session, so a
      // plain SELECT would leave gaps. generate_series + LEFT JOIN guarantees
      // one row per day for the full window, same fill-the-gaps pattern
      // /api/stats/elevation already uses for its 7-day window. The window length
      // depends on the tier (TIER_INSIGHTS_DAYS) and counts today.
      pool.query(
        `SELECT
           to_char(date_series.day, 'YYYY-MM-DD')      AS date,
           COALESCE(daily_stats.focus_minutes, 0)::int AS focus_minutes
         FROM generate_series(
           (NOW() AT TIME ZONE $3)::date - ($2::int * INTERVAL '1 day'),
           (NOW() AT TIME ZONE $3)::date,
           INTERVAL '1 day'
         ) AS date_series(day)
         LEFT JOIN daily_stats ON daily_stats.user_id = $1::int AND daily_stats.date = date_series.day::date
         ORDER BY date_series.day ASC`,
        [userId, TIER_INSIGHTS_DAYS[isElite ? 2 : 1] - 1, timezone],
      ),
      isElite
        ? pool.query(
            `SELECT
               skills.name                                                                          AS name,
               SUM(tasks.credited_minutes)::int                                                      AS minutes,
               ROUND(100.0 * SUM(tasks.credited_minutes) / SUM(SUM(tasks.credited_minutes)) OVER (), 1)::float AS percent
             FROM tasks
             JOIN skills ON skills.id = tasks.skill_id
             WHERE tasks.user_id::text = $1::text AND tasks.status = 'SUCCESS'
               AND tasks.completed_at >= date_trunc('month', NOW())
             GROUP BY skills.name
             ORDER BY minutes DESC`,
            [String(userId)],
          )
        : Promise.resolve({ rows: [] }),
      // Which lifetime focus-time milestones this user has already claimed —
      // the reward itself (credits + loot) is granted for free on every tier
      // in tasks.js; this is just visibility into that history, same as
      // everything else on this screen.
      pool.query(
        `SELECT minutes, claimed_at FROM focus_time_milestones WHERE user_id = $1 ORDER BY minutes ASC`,
        [userId],
      ),
      // The rated sessions behind the pattern cards, over PATTERN_DAYS on both tiers. The start time is the end time minus the minutes actually credited,
      // read in the user's own timezone. The note column is never selected. This
      // query has its own catch: the cards are a bonus, and if it fails (a database
      // that hasn't had the reflection columns yet, say) Insights must still load.
      pool.query(
        `SELECT
           tasks.reflection_rating                         AS rating,
           tasks.duration_minutes::int                     AS duration_minutes,
           skills.name                                     AS skill_name,
           EXTRACT(HOUR FROM (tasks.completed_at - make_interval(mins => tasks.credited_minutes::int)) AT TIME ZONE $2)::int AS start_hour
         FROM tasks
         LEFT JOIN skills ON skills.id = tasks.skill_id
         WHERE tasks.user_id = $1
           AND tasks.status = 'SUCCESS'
           AND tasks.credited_minutes > 0
           AND tasks.reflection_rating IS NOT NULL
           AND tasks.completed_at >= NOW() - ($3::int * INTERVAL '1 day')`,
        [String(userId), timezone, PATTERN_DAYS],
      ).catch(patternsErr => {
        console.error("REFLECTION_PATTERNS_QUERY_FAILED:", patternsErr.message);
        captureException(patternsErr, clerk_id, { context: "route_stats_insights_reflection_query" });
        return null;
      }),
    ]);

    let reflectionPatterns = null;
    if (ratedSessionsRes) {
      try {
        reflectionPatterns = buildPatterns(
          ratedSessionsRes.rows.map(row => ({
            rating:          row.rating,
            startHour:       row.start_hour,
            skillName:       row.skill_name,
            durationMinutes: row.duration_minutes,
          })),
          { isElite },
        );
      } catch (patternsErr) {
        console.error("REFLECTION_PATTERNS_ERROR:", patternsErr.message);
        captureException(patternsErr, clerk_id, { context: "route_stats_insights_pattern_build" });
      }
    }

    res.json({
      best_hour:            summaryRes.rows[0]?.best_hour ?? null,
      usual_start_hour:     (summaryRes.rows[0]?.timed_sessions ?? 0) >= USUAL_START_MIN_SESSIONS
        ? summaryRes.rows[0].usual_start_hour
        : null,
      top_skill_this_month: summaryRes.rows[0]?.top_skill_this_month ?? null,
      heatmap:              heatmapRes.rows,
      skill_breakdown:      isElite ? skillBreakdownRes.rows : null,
      total_focus_minutes:  totalFocusMinutes,
      focus_milestones:     focusMilestonesRes.rows,
      focus_milestone_thresholds: FOCUS_TIME_MILESTONES,
      reflection_patterns:  reflectionPatterns,
    });
  } catch (err) {
    console.error("INSIGHTS_ERROR:", err.message);
    captureException(err, clerk_id, { context: "route_stats_insights" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

module.exports = router;
