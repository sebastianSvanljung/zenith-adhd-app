const express = require("express");
const rateLimit = require("express-rate-limit");
const { resend } = require("../lib/clients.js");
const { isValidEmailFormat } = require("../lib/validation.js");
const { captureException } = require("../analytics.js");

const router = express.Router();

// ── Email subscribe (homepage) ────────────────────────────────────────────────
// Adds an email to the "General" Resend segment. Separate from contact.js —
// contact.js sends a one-off message, this grows a mailing list.

const GENERAL_SEGMENT_ID = "15a15b5c-0f15-4724-954a-cae1e3f64c72";

router.post("/email-subscribe", rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), async (req, res) => {
  const { email } = req.body;
  if (!isValidEmailFormat(email)) {
    return res.status(400).json({ error: "Invalid email" });
  }

  try {
    await resend.contacts.create({
      email,
      segments:     [{ id: GENERAL_SEGMENT_ID }],
      unsubscribed: false,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error("Resend subscribe error:", err);
    captureException(err, undefined, { context: "route_email_subscribe" });
    res.status(500).json({ error: "Failed to subscribe" });
  }
});

module.exports = router;
