const express = require("express");
const pool = require("../lib/db.js");
const { requireAuth } = require("../lib/auth.js");
const { bonusLimiter } = require("../lib/rateLimiters.js");
const { sseClients, sseTokens, presenceMap, broadcastPresence, pushUserPatch } = require("../lib/realtime.js");
const { getTodayChallenge } = require("../lib/dailyChallenge.js");
const { LOCAL_TODAY, LOCAL_COMPLETED_DAY, LOCAL_TODAY_TEXT } = require("../lib/localDay.js");
const { captureException } = require("../analytics.js");

const router = express.Router();

// ── Daily challenge reward ─────────────────────────────────────────────────────
// Awards a reward that scales with the active challenge's real difficulty (see
// lib/dailyChallenge.js), once per calendar day, the player's own (see lib/localDay.js).
// Re-derives which challenge is active today and checks the matching stat — computed from real completed
// tasks, same as /user/:externalId — before paying out, so this can't be
// claimed by calling the endpoint directly without meeting the requirement.
// sessions_today/skills_today only count tasks with credited_minutes >= 15 — without
// that floor, a run of trivial 5-minute sessions could complete a "sessions" or
// "skills" challenge for a fraction of the real time intended, stacking the challenge
// bonus on top of cheap base session credits.
router.post("/api/daily-challenge/claim", requireAuth, bonusLimiter, async (req, res) => {
  const clerkId = req.auth.userId;
  try {
    const statsRes = await pool.query(
      `SELECT
         ${LOCAL_TODAY_TEXT} AS local_today,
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
            AND ${LOCAL_COMPLETED_DAY} = ${LOCAL_TODAY}) AS skills_today
       FROM users WHERE external_id = $1`,
      [clerkId],
    );
    if (statsRes.rows.length === 0) {
      return res.status(404).json({ error: "USER_NOT_FOUND" });
    }

    const challenge = getTodayChallenge(statsRes.rows[0].local_today);
    const progress = challenge.metric === "minutes" ? parseInt(statsRes.rows[0].minutes_today, 10)
                    : challenge.metric === "skills"  ? parseInt(statsRes.rows[0].skills_today, 10)
                    : parseInt(statsRes.rows[0].sessions_today, 10);

    if (progress < challenge.target) {
      return res.status(403).json({ error: "CHALLENGE_NOT_COMPLETE", message: "Today's challenge isn't complete yet." });
    }

    const result = await pool.query(
      `UPDATE users
          SET system_credits             = system_credits + $2,
              daily_challenge_claimed_date = ${LOCAL_TODAY}
        WHERE external_id = $1
          AND (daily_challenge_claimed_date IS NULL
               OR daily_challenge_claimed_date < ${LOCAL_TODAY})
        RETURNING system_credits, daily_challenge_claimed_date`,
      [clerkId, challenge.reward],
    );
    if (result.rowCount === 0) {
      return res.status(409).json({ error: "ALREADY_CLAIMED", message: "Challenge already claimed today." });
    }
    pushUserPatch(clerkId).catch(() => {});
    res.json({ credits_earned: challenge.reward, system_credits: result.rows[0].system_credits });
  } catch (err) {
    console.error("DAILY_CHALLENGE_CLAIM_ERROR:", err.message);
    captureException(err, clerkId, { context: "route_daily_challenge_claim" });
    res.status(500).json({ error: "SERVER_ERROR" });
  }
});

// Issues a one-time UUID that the client exchanges for an SSE connection.
// Keeps the Clerk JWT out of URLs (and therefore out of nginx/proxy access logs).
router.post("/api/stream-token", requireAuth, (req, res) => {
  const { randomUUID } = require("crypto");
  const token = randomUUID();
  const expiresAt = Date.now() + 30_000; // valid for 30 seconds
  sseTokens.set(token, { userId: req.auth.userId, expiresAt });
  setTimeout(() => sseTokens.delete(token), 30_000); // guaranteed cleanup
  res.json({ token });
});

router.get("/api/stream/:externalId", async (req, res) => {
  const { externalId } = req.params;
  const ot = req.query.t; // one-time token

  if (!ot) return res.status(401).end();
  const entry = sseTokens.get(ot);
  if (!entry || entry.expiresAt < Date.now() || entry.userId !== externalId) {
    return res.status(401).end();
  }
  sseTokens.delete(ot); // single use

  res.setHeader("Content-Type",  "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection",    "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // disable nginx proxy buffering
  res.flushHeaders();

  sseClients.set(externalId, res);
  res.write(":connected\n\n");

  // Send current presence snapshot immediately so the grid is populated on load
  if (presenceMap.size > 0) {
    const sessions = [...presenceMap.values()];
    res.write(`data: ${JSON.stringify({ type: "presence", data: sessions })}\n\n`);
  }

  // Keepalive comment every 25s — prevents proxies from closing idle connections
  const ping = setInterval(() => res.write(":ping\n\n"), 25_000);

  req.on("close", () => {
    clearInterval(ping);
    sseClients.delete(externalId);
    // Guard: remove presence if the tab closed mid-session (complete/fail normally handles this)
    if (presenceMap.has(externalId)) {
      presenceMap.delete(externalId);
      broadcastPresence();
    }
  });
});

module.exports = router;
