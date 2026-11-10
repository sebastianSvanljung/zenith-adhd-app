const express = require("express");
const pool = require("../lib/db.js");
const { clerkClient } = require("../lib/clients.js");
const { requireAuth } = require("../lib/auth.js");
const { mutationLimiter } = require("../lib/rateLimiters.js");
const { pushUserPatch } = require("../lib/realtime.js");
const { isReservedUsername } = require("../lib/validation.js");
const { LOCAL_TODAY, LOCAL_COMPLETED_DAY, LOCAL_TODAY_TEXT } = require("../lib/localDay.js");
const { challengeIndexFor, CHALLENGES } = require("../lib/dailyChallenge.js");
const { captureException } = require("../analytics.js");

const router = express.Router();

router.post("/user", requireAuth, async (req, res) => {
  const clerkId = req.auth.userId;

  // Identity is read from Clerk rather than the request body. The client can claim
  // any username/email it likes, and the mobile app historically sent the Clerk ID
  // as the username with an empty email — which left every row unidentifiable in
  // the admin panel. req.auth.userId is already verified, so Clerk is authoritative.
  let username = null;
  let email    = null;
  try {
    const clerkUser = await clerkClient.users.getUser(clerkId);
    email =
      clerkUser.emailAddresses.find(address => address.id === clerkUser.primaryEmailAddressId)?.emailAddress ??
      clerkUser.emailAddresses[0]?.emailAddress ??
      null;
    username =
      clerkUser.username ||
      [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
      email?.split("@")[0] ||
      clerkId;
  } catch (clerkLookupErr) {
    // Clerk unreachable — fall back to the ID rather than blocking account creation.
    captureException(clerkLookupErr, clerkId, { context: "route_user_create_clerk_lookup" });
    username = clerkId;
  }

  // Derived names aren't user-chosen, so a reserved match falls back instead of
  // rejecting — otherwise someone whose email happens to start with "admin"
  // could never create an account.
  if (isReservedUsername(username)) username = clerkId;

  const creationClient = await pool.connect();
  try {
    await creationClient.query("BEGIN");

    const userCreationRes = await creationClient.query(
      "INSERT INTO users (external_id, username, email_address, level, xp, streak, total_xp, current_level) VALUES ($1, $2, $3, 1, 0, 0, 0, 1) RETURNING *",
      [clerkId, username, email],
    );

    const newUser = userCreationRes.rows[0];

    await creationClient.query(
      `INSERT INTO user_skills (user_id, skill_id, xp, level, next_level_xp, prestige_level)
       SELECT $1, id, 0, 1, 500, 0 FROM skills`,
      [newUser.id],
    );

    const postUserMasteryRes = await creationClient.query(
      `SELECT user_skills.id, user_skills.skill_id, skills.name AS skill_name, user_skills.xp AS current_xp,
              user_skills.level AS current_level, user_skills.next_level_xp, user_skills.prestige_level
       FROM user_skills
       JOIN skills ON user_skills.skill_id = skills.id
       WHERE user_skills.user_id = $1
       ORDER BY skills.name`,
      [newUser.id],
    );
    newUser.mastery = postUserMasteryRes.rows;

    await creationClient.query("COMMIT");
    res.status(201).json(newUser);
  } catch (err) {
    await creationClient.query("ROLLBACK");
    console.error("INITIALIZATION_FATAL:", err.message);
    captureException(err, clerkId, { context: "route_user_create" });
    res.status(500).json({ error: err.message });
  } finally {
    creationClient.release();
  }
});

router.get("/user/:externalId", requireAuth, async (req, res) => {
  const externalId = req.auth.userId;
  try {
    const userDetailsRes = await pool.query(
      `SELECT *,
              COALESCE(system_credits, 0) AS system_credits,
              COALESCE(role, 'FREE')      AS role,
              COALESCE(account_tier, 0)  AS account_tier,
              ${LOCAL_TODAY_TEXT}         AS local_today,
              (SELECT COUNT(*) FROM tasks
               WHERE user_id::text = users.id::text
                 AND status = 'SUCCESS' AND credited_minutes >= 15
                 AND ${LOCAL_COMPLETED_DAY} = ${LOCAL_TODAY}) AS sessions_today,
              (SELECT COALESCE(SUM(credited_minutes), 0) FROM tasks
               WHERE user_id::text = users.id::text
                 AND status = 'SUCCESS'
                 AND ${LOCAL_COMPLETED_DAY} = ${LOCAL_TODAY}) AS minutes_today,
              (SELECT COUNT(DISTINCT skill_id) FROM tasks
               WHERE user_id::text = users.id::text
                 AND status = 'SUCCESS' AND credited_minutes >= 15
                 AND ${LOCAL_COMPLETED_DAY} = ${LOCAL_TODAY}) AS skills_today,
              CASE
                WHEN streak_last_updated IS NULL THEN 0
                ELSE FLOOR(EXTRACT(EPOCH FROM (NOW() - streak_last_updated)) / 86400)::int
              END AS days_since_last_session,
              (SELECT COALESCE(json_agg(day_flags ORDER BY day_flags.day), '[]')
               FROM (
                 SELECT
                   gs.day::date AS day,
                   EXISTS (
                     SELECT 1 FROM tasks
                     WHERE user_id::text = users.id::text
                       AND status = 'SUCCESS'
                       AND ${LOCAL_COMPLETED_DAY} = gs.day::date
                   ) AS completed
                 FROM generate_series(${LOCAL_TODAY} - INTERVAL '6 days', ${LOCAL_TODAY}, INTERVAL '1 day') AS gs(day)
               ) day_flags
              ) AS last_7_days,
              (SELECT json_build_object(
                 'credits',     credits_awarded,
                 'active_days', active_days,
                 'week_start',  week_start
               )
               FROM leaderboard_rewards
               WHERE user_id = users.id AND acknowledged_at IS NULL
               ORDER BY week_start DESC
               LIMIT 1
              ) AS unseen_leaderboard_win
       FROM users WHERE external_id = $1`,
      [externalId],
    );
    if (userDetailsRes.rows.length === 0)
      return res.status(404).json({ error: "USER_NOT_FOUND" });

    const activeUser = userDetailsRes.rows[0];

    if (activeUser.is_banned)
      return res.status(403).json({ error: "USER_BANNED", reason: activeUser.ban_reason || "Your account has been banned." });

    const activeMasteryRes = await pool.query(
      `SELECT user_skills.id, user_skills.skill_id, skills.name AS skill_name, user_skills.xp AS current_xp,
              user_skills.level AS current_level, user_skills.next_level_xp, user_skills.prestige_level,
              user_skills.prestige_boost_until
       FROM user_skills
       JOIN skills ON user_skills.skill_id = skills.id
       WHERE user_skills.user_id = $1
       ORDER BY skills.name`,
      [activeUser.id],
    );
    activeUser.mastery = activeMasteryRes.rows;
    const dailyChallengeIndex = challengeIndexFor(activeUser.local_today);
    activeUser.daily_challenge_index  = dailyChallengeIndex;
    activeUser.daily_challenge_reward = CHALLENGES[dailyChallengeIndex % CHALLENGES.length].reward;

    res.json(activeUser);
  } catch (err) {
    captureException(err, externalId, { context: "route_user_get" });
    res.status(500).json({ error: "DATABASE_ERROR" });
  }
});

// Onboarding used to be remembered only on the phone, so a reinstall or a new
// device replayed it. This records it on the account too, and the app checks
// both. Idempotent: calling it again for someone who already finished is fine.
router.post("/api/onboarding/complete", requireAuth, mutationLimiter, async (req, res) => {
  const externalId = req.auth.userId;
  try {
    const updateRes = await pool.query(
      "UPDATE users SET has_seen_onboarding = true WHERE external_id = $1 RETURNING id",
      [externalId],
    );
    if (updateRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    res.json({ success: true });
  } catch (err) {
    console.error("ONBOARDING_COMPLETE_ERROR:", err.message);
    captureException(err, externalId, { context: "route_onboarding_complete" });
    res.status(500).json({ error: "DATABASE_ERROR" });
  }
});

// ── GDPR account deletion ─────────────────────────────────────────────────────
// Permanently deletes all user data across every table. Irreversible.
router.delete("/user/account", requireAuth, mutationLimiter, async (req, res) => {
  const clerkId = req.auth.userId;

  // Clerk goes first. If it fails, nothing else has happened — the account is
  // untouched and safe to retry. Doing it in this order matters: the reverse
  // (database first, Clerk after) means a failed Clerk deletion leaves the Clerk
  // identity alive after the database row is already gone, and the next sign-in
  // hits a 404 that loadUser() treats as a brand-new user, silently recreating
  // the account someone just asked to delete.
  try {
    await clerkClient.users.deleteUser(clerkId);
  } catch (err) {
    console.error("ACCOUNT_DELETE_CLERK_FAILED:", err.message);
    captureException(err, clerkId, { context: "route_account_delete_clerk" });
    return res.status(500).json({ error: "DELETE_FAILED" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const userRes = await client.query(      
      "SELECT id FROM users WHERE external_id = $1",
      [clerkId],
    );
    if (userRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.json({ success: true });
    }
    const userId = userRes.rows[0].id;

    await client.query("DELETE FROM inventory          WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM user_skills        WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM tasks              WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM daily_stats        WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM push_subscriptions WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM user_achievements  WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM users              WHERE id      = $1", [userId]);

    await client.query("COMMIT");
    res.json({ success: true });
  } catch (err) {
    await client.query("ROLLBACK");
    // The Clerk identity is already gone at this point — the user can't sign
    // back in to retry, so this is now a background cleanup problem, not a
    // user-facing one.
    console.error("ACCOUNT_DELETE_DB_FAILED (Clerk identity already removed):", err.message);
    captureException(err, clerkId, { context: "route_account_delete_db" });
    res.status(500).json({ error: "DELETE_FAILED" });
  } finally {
    client.release();
  }
});

module.exports = router;
