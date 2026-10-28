const express = require("express");
const pool = require("../lib/db.js");
const { requireAuth } = require("../lib/auth.js");
const { canonicalTimezone, TIMEZONE_CHANGE_COOLDOWN_HOURS } = require("../lib/timezone.js");
const { captureException } = require("../analytics.js");

const router = express.Router();

// ── Push notification subscription ───────────────────────────────────────────
router.post("/api/push/vapid-key", (req, res) => {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

router.post("/api/push/subscribe", requireAuth, async (req, res) => {
  const { subscription } = req.body;
  if (!subscription?.endpoint) return res.status(400).json({ error: "Invalid payload" });
  const clerkId = req.auth.userId;
  try {
    const userRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [clerkId]);
    if (!userRes.rows.length) return res.status(404).json({ error: "User not found" });
    const userId = userRes.rows[0].id;
    await pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, subscription)
       VALUES ($1, $2, $3)
       ON CONFLICT (endpoint) DO UPDATE SET subscription = EXCLUDED.subscription`,
      [userId, subscription.endpoint, JSON.stringify(subscription)],
    );
    res.json({ ok: true });
  } catch (err) {
    console.error("Push subscribe error:", err.message);
    captureException(err, clerkId, { context: "route_push_subscribe" });
    res.status(500).json({ error: "Failed to save subscription" });
  }
});

router.delete("/api/push/unsubscribe", requireAuth, async (req, res) => {
  const { endpoint } = req.body;
  if (!endpoint) return res.status(400).json({ error: "Missing endpoint" });
  // Scope delete to the authenticated user — prevents one user from removing another's subscription
  await pool.query(
    `DELETE FROM push_subscriptions
     WHERE endpoint = $1
       AND user_id  = (SELECT id FROM users WHERE external_id = $2)`,
    [endpoint, req.auth.userId],
  ).catch(() => {});
  res.json({ ok: true });
});

// Stores the Expo push token and device timezone so the server can send
// personalised mobile push at the right local time for each user.
router.post("/api/push/register-token", requireAuth, async (req, res) => {
  const { token, timezone } = req.body;
  if (typeof token !== "string" || !token.startsWith("ExponentPushToken[")) {
    return res.status(400).json({ error: "Invalid Expo push token" });
  }

  // A real timezone name, or null. A missing or made-up one leaves the stored
  // timezone alone; it used to overwrite it with UTC, which quietly moved the
  // person's Neural Clock windows.
  const deviceTimezone = canonicalTimezone(timezone);

  const tokenClient = await pool.connect();
  try {
    await tokenClient.query("BEGIN");

    const userRes = await tokenClient.query(
      "SELECT id FROM users WHERE external_id = $1",
      [req.auth.userId],
    );
    if (!userRes.rows.length) {
      await tokenClient.query("ROLLBACK");
      return res.status(404).json({ error: "User not found" });
    }

    const userId = userRes.rows[0].id;

    await tokenClient.query(
      `INSERT INTO expo_push_tokens (user_id, token)
       VALUES ($1, $2)
       ON CONFLICT (token) DO NOTHING`,
      [userId, token],
    );

    // Keeps the timezone up to date when the device really moves, but only once per
    // cooldown. The timezone decides which Neural Clock window a session starts in
    // (x1.5 late evening, halved after midnight), so a phone that could report a
    // different one before every session could always pick the best window.
    // Every rule is in the WHERE: unchanged values don't restart the cooldown, and a
    // name the database can't use in its own AT TIME ZONE queries is refused.
    // Refused changes are silent: the token above is still saved.
    if (deviceTimezone) {
      await tokenClient.query(
        `UPDATE users SET timezone = $1, timezone_changed_at = NOW()
         WHERE id = $2
           AND timezone IS DISTINCT FROM $1
           AND (timezone_changed_at IS NULL
                OR timezone_changed_at < NOW() - make_interval(hours => $3))
           AND EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = $1)`,
        [deviceTimezone, userId, TIMEZONE_CHANGE_COOLDOWN_HOURS],
      );
    }

    await tokenClient.query("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    await tokenClient.query("ROLLBACK");
    console.error("register-token error:", err.message);
    captureException(err, req.auth.userId, { context: "route_push_register_token" });
    res.status(500).json({ error: "Failed to save token" });
  } finally {
    tokenClient.release();
  }
});

module.exports = router;
