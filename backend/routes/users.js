const express = require("express");
const pool = require("../lib/db.js");
const { clerkClient } = require("../lib/clients.js");
const { requireAuth } = require("../lib/auth.js");
const { allowBannedAccounts } = require("../lib/banExemption.js");
const { mutationLimiter } = require("../lib/rateLimiters.js");
const { pushUserPatch } = require("../lib/realtime.js");
const { isReservedUsername } = require("../lib/validation.js");
const { LOCAL_TODAY, LOCAL_COMPLETED_DAY, LOCAL_TODAY_TEXT } = require("../lib/localDay.js");
const { challengeIndexFor, CHALLENGES } = require("../lib/dailyChallenge.js");
const { xpRequiredForLevel } = require("../lib/economy.js");
const { track: trackEvent, captureException } = require("../analytics.js");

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
       SELECT $1, id, 0, 1, $2::integer, 0 FROM skills`,
      [newUser.id, xpRequiredForLevel(1)],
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
    trackEvent(clerkId, "account_created");
    res.status(201).json(newUser);
  } catch (err) {
    await creationClient.query("ROLLBACK");
    console.error("INITIALIZATION_FATAL:", err.message);
    captureException(err, clerkId, { context: "route_user_create" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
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
              user_skills.level AS current_level, user_skills.next_level_xp, user_skills.prestige_level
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
    const firstTimeRes = await pool.query(
      "UPDATE users SET has_seen_onboarding = true WHERE external_id = $1 AND has_seen_onboarding IS NOT TRUE RETURNING id",
      [externalId],
    );
    if (firstTimeRes.rows.length > 0) {
      trackEvent(externalId, "onboarding_completed");
      return res.json({ success: true });
    }

    const existingRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (existingRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    res.json({ success: true });
  } catch (err) {
    console.error("ONBOARDING_COMPLETE_ERROR:", err.message);
    captureException(err, externalId, { context: "route_onboarding_complete" });
    res.status(500).json({ error: "DATABASE_ERROR" });
  }
});

async function removeClerkLogin(clerkId) {
  try {
    await clerkClient.users.deleteUser(clerkId);
  } catch (err) {
    if (err.status === 404) return;
    throw err;
  }
}

// A banned account can still delete its own data: that is theirs to take back, and a
// ban is not a reason to keep it.
router.delete("/user/account", allowBannedAccounts, requireAuth, mutationLimiter, async (req, res) => {
  const clerkId = req.auth.userId;
  const client = await pool.connect();
  let loginRemoved = false;

  try {
    await client.query("BEGIN");

    const userRes = await client.query(
      "SELECT id FROM users WHERE external_id = $1",
      [clerkId],
    );

    if (userRes.rows.length > 0) {
      const userId = userRes.rows[0].id;

      await client.query("DELETE FROM inventory              WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM user_skills            WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM tasks                  WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM daily_stats            WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM push_subscriptions     WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM user_achievements      WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM task_templates         WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM focus_time_milestones  WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM skill_level_milestones WHERE user_id = $1", [userId]);
      await client.query("DELETE FROM streak_milestones      WHERE user_id = $1", [userId]);

      const legacyTableRes = await client.query("SELECT to_regclass('public.system_modules') AS legacy_table");
      if (legacyTableRes.rows[0].legacy_table) {
        await client.query("DELETE FROM system_modules WHERE owner_id = $1", [userId]);
      }

      await client.query("DELETE FROM users WHERE id = $1", [userId]);
    }

    await removeClerkLogin(clerkId);
    loginRemoved = true;

    await client.query("COMMIT");
    res.json({ success: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("ACCOUNT_DELETE_FAILED:", err.message);
    captureException(err, clerkId, {
      context: loginRemoved ? "route_account_delete_commit" : "route_account_delete",
    });
    res.status(500).json({ error: loginRemoved ? "DELETE_INCOMPLETE" : "DELETE_FAILED" });
  } finally {
    client.release();
  }
});

module.exports = router;
