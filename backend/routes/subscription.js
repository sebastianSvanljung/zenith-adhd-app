const express = require("express");
const pool = require("../lib/db.js");
const { requireAuth } = require("../lib/auth.js");
const { syncLimiter, mutationLimiter } = require("../lib/rateLimiters.js");
const { pushUserPatch } = require("../lib/realtime.js");
const { VALID_SKILLS } = require("../lib/validation.js");
const { CREDIT_BY_RARITY } = require("../LootData.js");
const { xpRequiredForLevel } = require("../lib/economy.js");
const { evaluateAchievements } = require("../achievementService.js");
const { track: trackEvent, captureException } = require("../analytics.js");
const { trackPlanChange } = require("../lib/planChange.js");

const router = express.Router();

// ── Subscription sync ────────────────────────────────────────────────────────

const REVENUECAT_SECRET_KEY = process.env.REVENUECAT_SECRET_KEY;
const ENTITLEMENT_ROLES = {
  PRO:   { role: "PRO",   accountTier: 1 },
  ELITE: { role: "ELITE", accountTier: 2 },
};


router.post("/subscription/sync", requireAuth, syncLimiter, async (req, res) => {
  if (!REVENUECAT_SECRET_KEY) {
    return res.status(503).json({ error: "SYNC_NOT_CONFIGURED" });
  }
  const clerkUserId = req.auth.userId;

  try {
    const currentUserRes = await pool.query(
      "SELECT COALESCE(role, 'FREE') AS role, COALESCE(account_tier, 0) AS account_tier FROM users WHERE external_id = $1",
      [clerkUserId],
    );
    if (currentUserRes.rows.length === 0) {
      return res.status(404).json({ error: "USER_NOT_FOUND" });
    }
    const currentRole = currentUserRes.rows[0].role;
    const currentTier = currentUserRes.rows[0].account_tier;

    const subscriberResponse = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(clerkUserId)}`,
      { headers: { Authorization: `Bearer ${REVENUECAT_SECRET_KEY}` } },
    );
    if (!subscriberResponse.ok) {
      console.error(`[SUBSCRIPTION_SYNC] RevenueCat returned ${subscriberResponse.status} for ${clerkUserId}`);
      return res.status(502).json({ error: "REVENUECAT_UNAVAILABLE" });
    }

    const { subscriber } = await subscriberResponse.json();
    const entitlements = subscriber?.entitlements ?? {};
    const now = new Date();

    // ELITE is checked last so it wins if both were somehow active at once!
   
    const activeNames = new Set(
      Object.entries(entitlements)
        .filter(([, entitlement]) => !entitlement.expires_date || new Date(entitlement.expires_date) > now)
        .map(([name]) => name.toUpperCase()),
    );
    let resolved = { role: "FREE", accountTier: 0 };
    for (const [entitlementName, mapping] of Object.entries(ENTITLEMENT_ROLES)) {
      if (activeNames.has(entitlementName)) resolved = mapping;
    }

  
    if (resolved.accountTier < currentTier) {
      return res.json({ role: currentRole, account_tier: currentTier });
    }

    await pool.query(
      "UPDATE users SET role = $1, account_tier = $2 WHERE external_id = $3",
      [resolved.role, resolved.accountTier, clerkUserId],
    );
    console.log(`[SUBSCRIPTION_SYNC] ${clerkUserId} → ${resolved.role}`);
    trackPlanChange(clerkUserId, currentRole, resolved.role);

    res.json({ role: resolved.role, account_tier: resolved.accountTier });
  } catch (err) {
    console.error("[SUBSCRIPTION_SYNC] failed:", err.message);
    captureException(err, clerkUserId, { context: "route_subscription_sync" });
    res.status(500).json({ error: "SYNC_FAILED" });
  }
});

router.post("/skills/prestige", requireAuth, mutationLimiter, async (req, res) => {
  const { skillName } = req.body;
  const externalId = req.auth.userId;

  if (!skillName || !VALID_SKILLS.has(skillName.toUpperCase()))
    return res.status(400).json({ error: "Invalid skill name" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");


    const prestigeUserRes = await client.query(
      "SELECT id FROM users WHERE external_id = $1 FOR UPDATE",
      [externalId],
    );
    if (prestigeUserRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "USER_NOT_FOUND" });
    }
    const userId = prestigeUserRes.rows[0].id;

    const skillRes = await client.query(
      `UPDATE user_skills
       SET level = 1, xp = 0,
           prestige_level      = COALESCE(user_skills.prestige_level, 0) + 1,
           next_level_xp       = $3::integer
       FROM skills
       WHERE user_skills.skill_id = skills.id
         AND user_skills.user_id = $1
         AND LOWER(skills.name) = LOWER($2)
         AND user_skills.level >= 99
       RETURNING user_skills.*, skills.name AS skill_name`,
      [userId, skillName, xpRequiredForLevel(1)],
    );

    if (skillRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "REQUIREMENTS_NOT_MET" });
    }

    
    const newPrestigeLevel = skillRes.rows[0].prestige_level;
    const prestigeReward   = CREDIT_BY_RARITY["Mythic"];
    const creditRes = await client.query(
      `UPDATE users
       SET system_credits = COALESCE(system_credits, 0) + $1
       WHERE id = $2
       RETURNING system_credits`,
      [prestigeReward, userId],
    );

   
    let unlockedAchievements = [];
    await client.query("SAVEPOINT achievements");
    try {
      unlockedAchievements = await evaluateAchievements(userId, client);
      await client.query("RELEASE SAVEPOINT achievements");
    } catch (achievementErr) {
      await client.query("ROLLBACK TO SAVEPOINT achievements");
      console.error("[achievements] evaluation failed, prestige completed anyway:", achievementErr.message);
      captureException(achievementErr, externalId, { context: "route_subscription_prestige_achievements" });
      unlockedAchievements = [];
    }

    await client.query("COMMIT");

    for (const achievement of unlockedAchievements) {
      trackEvent(externalId, "achievement_unlocked", {
        key:      achievement.key,
        category: achievement.category,
        rarity:   achievement.lootRarity,
      });
    }

    await pushUserPatch(externalId).catch(() => {});

    res.json({
      success:          true,
      message:          "PRESTIGE_COMPLETE",
      skill:            skillRes.rows[0],
      system_credits:   creditRes.rows[0]?.system_credits,
      drop:             { rarity: "Mythic", credits_earned: prestigeReward },
      redzoneImmunity:  newPrestigeLevel === 1,
      achievements_unlocked: unlockedAchievements,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    captureException(err, externalId, { context: "route_subscription_prestige" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  } finally {
    client.release();
  }
});

module.exports = router;
