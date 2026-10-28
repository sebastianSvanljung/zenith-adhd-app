const express = require("express");
const pool = require("../lib/db.js");
const { captureException } = require("../analytics.js");

const revenuecatWebhookRouter = express.Router();

const APPLE_PRODUCT_ROLES = {
  "org.zenithapp.mobile.pro_monthly":   { role: "PRO",   accountTier: 1 },
  "org.zenithapp.mobile.elite_monthly": { role: "ELITE", accountTier: 2 },
};

revenuecatWebhookRouter.post("/webhooks/revenuecat", async (req, res) => {
  const webhookSecret = process.env.REVENUECAT_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.warn("[REVENUECAT] Webhook secret not configured — rejecting request");
    return res.status(503).json({ error: "WEBHOOK_NOT_CONFIGURED" });
  }
  if (req.headers.authorization !== `Bearer ${webhookSecret}`) {
    return res.status(401).json({ error: "UNAUTHORIZED" });
  }

  const { event } = req.body ?? {};
  if (!event?.type || !event?.app_user_id) {
    return res.status(400).json({ error: "INVALID_PAYLOAD" });
  }

  const clerkUserId = event.app_user_id;
  const eventType   = event.type;

  try {
    if (["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION"].includes(eventType)) {
      // On PRODUCT_CHANGE, `product_id` is the product the subscriber switched FROM —
      // the product they switched TO is `new_product_id`. Every other event type here
      // only ever has `product_id`, so it's the correct fallback for those.
      const currentProductId = event.new_product_id ?? event.product_id;
      const mapping = APPLE_PRODUCT_ROLES[currentProductId];
      if (!mapping) {
        console.warn(`[REVENUECAT] Unknown product_id: ${currentProductId}`);
        return res.json({ received: true });
      }
      await pool.query(
        "UPDATE users SET role = $1, account_tier = $2 WHERE external_id = $3",
        [mapping.role, mapping.accountTier, clerkUserId],
      );
      console.log(`[REVENUECAT] ${eventType}: ${clerkUserId} → ${mapping.role}`);

    } else if (["EXPIRATION", "BILLING_ISSUE"].includes(eventType)) {
      await pool.query(
        "UPDATE users SET role = 'FREE', account_tier = 0 WHERE external_id = $1",
        [clerkUserId],
      );
      console.log(`[REVENUECAT] ${eventType}: ${clerkUserId} → FREE`);
    }
    // CANCELLATION is intentionally ignored — the subscription is still active
    // until the period ends. Access is revoked only on EXPIRATION.
  } catch (dbError) {
    console.error("[REVENUECAT] DB update failed:", dbError.message);
    captureException(dbError, clerkUserId, { context: "route_webhook_revenuecat_db" });
    return res.status(500).json({ error: "DATABASE_ERROR" });
  }

  res.json({ received: true });
});

module.exports = { revenuecatWebhookRouter };
