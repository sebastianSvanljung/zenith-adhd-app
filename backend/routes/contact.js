const express = require("express");
const rateLimit = require("express-rate-limit");
const { resend } = require("../lib/clients.js");
const { escapeHtml } = require("../lib/validation.js");

const router = express.Router();

// ── Contact form ─────────────────────────────────────────────────────────────


router.post("/contact", rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), async (req, res) => {
  const { email, topic, message } = req.body;
  if (!email || !message) return res.status(400).json({ error: "Missing fields" });
  if (typeof email !== "string"   || email.length   > 320) return res.status(400).json({ error: "Invalid email" });
  if (typeof message !== "string" || message.length > 5000) return res.status(400).json({ error: "Message too long" });
  if (topic  && (typeof topic !== "string" || topic.length > 200)) return res.status(400).json({ error: "Topic too long" });

  const safeEmail   = escapeHtml(email);
  const safeTopic   = topic ? escapeHtml(topic) : "—";
  const safeMessage = escapeHtml(message).replace(/\n/g, "<br/>");

  try {
    await resend.emails.send({
      from: "Zenith <noreply@zenithapp.org>",
      to:   "contact@zenithapp.org",
      replyTo: email,
      subject: `[Zenith Contact] ${safeTopic}`,
      // Inline styles and a table for the From/Topic rows on purpose — email
      // clients don't load stylesheets, and Outlook's desktop renderer (Word's
      // engine) ignores flexbox and grid entirely, so a table is still the one
      // layout that reliably lines up across every real client. A light body on
      // a dark header (not the app's all-dark theme) is deliberate too: this is
      // an internal notification read mostly in Gmail, and a wall of dark
      // background behind body copy is the one thing email dark-mode handling
      // across clients is genuinely inconsistent about.
      html: `
        <div style="background-color:#f4f5f7;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
          <div style="max-width:520px;margin:0 auto;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
            <div style="background-color:#0a0e16;padding:28px 32px;text-align:center;">
              <img src="https://zenithapp.org/logo6.png" width="40" height="40" alt="Zenith" style="display:block;margin:0 auto 10px;border-radius:9px;" />
              <span style="color:#ffffff;font-size:14px;font-weight:700;letter-spacing:2px;">ZENITH</span>
            </div>
            <div style="padding:32px;">
              <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.5px;color:#22d3ee;text-transform:uppercase;">New contact form message</p>
              <h1 style="margin:0 0 22px;font-size:21px;line-height:1.3;color:#0a0e16;">${safeTopic}</h1>
              <table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:22px;">
                <tr>
                  <td style="padding:0;font-size:13px;color:#6b7280;width:56px;vertical-align:top;">From</td>
                  <td style="padding:0;font-size:14px;color:#111827;">
                    <a href="mailto:${safeEmail}" style="color:#0a0e16;text-decoration:none;font-weight:600;">${safeEmail}</a>
                  </td>
                </tr>
              </table>
              <div style="border-top:1px solid #e5e7eb;padding-top:20px;">
                <p style="margin:0;font-size:14px;line-height:1.65;color:#1f2937;">${safeMessage}</p>
              </div>
            </div>
            <div style="padding:18px 32px;background-color:#f9fafb;border-top:1px solid #e5e7eb;text-align:center;">
              <p style="margin:0 0 10px;font-size:12px;color:#9ca3af;">Sent from the contact form at <a href="https://zenithapp.org" style="color:#22d3ee;text-decoration:none;">zenithapp.org</a></p>
              <a href="https://apps.apple.com/app/id6778361410" style="font-size:12px;font-weight:600;color:#0a0e16;text-decoration:none;">Get Zenith on the App Store →</a>
            </div>
          </div>
        </div>
      `,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error("Resend error:", err);
    res.status(500).json({ error: "Failed to send" });
  }
});

module.exports = router;
