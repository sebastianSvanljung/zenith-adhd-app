const express = require("express");
const pool = require("../lib/db.js");
const { requireAuth } = require("../lib/auth.js");
const { mutationLimiter } = require("../lib/rateLimiters.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { VALID_DURATIONS } = require("../lib/validation.js");
const { GRACE_MINUTES, EARLY_START_MINUTES } = require("../lib/focusTogetherRules.js");

const router = express.Router();

// ── Focus Together scheduling ───────────────────────────────────────────────
// Lets two friends agree on a time to each run their own ordinary session in
// parallel. Free for every tier — scheduling *with* someone is a network
// feature, and gating it would punish the paying user whenever their friend
// can't join. Deliberately not a live-synced timer: each side starts a
// completely normal task through the existing POST /api/tasks flow (see the
// focusSessionId handling there), and this table just tracks the invite and
// which real task each side eventually linked to it.
const MAX_ADVANCE_DAYS = 14;
const MAX_PENDING_INVITES = 10;

// Returns the value as a positive whole number, or null if it isn't one. Ids
// from the request are checked before they reach SQL, so a malformed id gets
// a clean 400 instead of a database error.
function parsePositiveInt(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

router.post("/api/focus-together/sessions", requireAuth, mutationLimiter, async (req, res) => {
  const { friendUserId, scheduledAt, durationMinutes } = req.body;
  const externalId = req.auth.userId;

  const friendId = parsePositiveInt(friendUserId);
  if (!friendId) return res.status(400).json({ error: "INVALID_FRIEND_ID" });

  const parsedDuration = parseInt(durationMinutes);
  if (!VALID_DURATIONS.has(parsedDuration)) {
    return res.status(400).json({ error: "Duration must be 5, 15, 30, 60, 90, or 120 minutes" });
  }

  const scheduledDate = new Date(scheduledAt);
  const now = new Date();
  if (Number.isNaN(scheduledDate.getTime()) || scheduledDate <= now) {
    return res.status(400).json({ error: "scheduledAt must be a future timestamp" });
  }
  if (scheduledDate.getTime() - now.getTime() > MAX_ADVANCE_DAYS * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ error: `Can't schedule more than ${MAX_ADVANCE_DAYS} days out` });
  }

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (!selfRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    if (friendId === selfId) {
      return res.status(400).json({ error: "Can't schedule a session with yourself" });
    }

    const friendshipRes = await pool.query(
      `SELECT id FROM friendships
       WHERE status = 'ACCEPTED'
         AND ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))`,
      [selfId, friendId],
    );
    if (!friendshipRes.rows.length) return res.status(403).json({ error: "NOT_FRIENDS" });

    // One open invite per friend, and a small cap overall, so a single user
    // can't stack up invites (and the push notifications that come with them).
    const pendingRes = await pool.query(
      "SELECT invitee_id FROM focus_together_sessions WHERE creator_id = $1 AND status = 'PENDING'",
      [selfId],
    );
    if (pendingRes.rows.some(row => row.invitee_id === friendId)) {
      return res.status(409).json({ error: "INVITE_ALREADY_PENDING" });
    }
    if (pendingRes.rows.length >= MAX_PENDING_INVITES) {
      return res.status(429).json({ error: "TOO_MANY_PENDING_INVITES" });
    }

    const insertRes = await pool.query(
      `INSERT INTO focus_together_sessions (creator_id, invitee_id, scheduled_at, duration_minutes, status)
       VALUES ($1, $2, $3, $4, 'PENDING')
       RETURNING id, scheduled_at, duration_minutes, status`,
      [selfId, friendId, scheduledDate.toISOString(), parsedDuration],
    );

    const creatorRes = await pool.query("SELECT username FROM users WHERE id = $1", [selfId]);
    const creatorUsername = creatorRes.rows[0]?.username ?? "A friend";
    sendExpoPushToUser(friendId, {
      title: "Focus Together invite",
      body: `${creatorUsername} wants to focus together — tap to respond.`,
      data: { type: "focus_together_invite", id: insertRes.rows[0].id },
    }).catch(() => {});

    res.status(201).json({
      id:              insertRes.rows[0].id,
      scheduledAt:     insertRes.rows[0].scheduled_at,
      durationMinutes: insertRes.rows[0].duration_minutes,
      status:          insertRes.rows[0].status,
    });
  } catch (err) {
    console.error("FOCUS_TOGETHER_SCHEDULE_ERROR:", err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get("/api/focus-together/sessions", requireAuth, async (req, res) => {
  const externalId = req.auth.userId;
  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (!selfRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const sessionsRes = await pool.query(
      `SELECT fts.id, fts.scheduled_at, fts.duration_minutes, fts.status,
              fts.creator_id, fts.invitee_id,
              fts.creator_task_id, fts.invitee_task_id,
              creator.username AS creator_username,
              invitee.username AS invitee_username
       FROM focus_together_sessions fts
       JOIN users creator ON creator.id = fts.creator_id
       JOIN users invitee ON invitee.id = fts.invitee_id
       WHERE (fts.creator_id = $1 OR fts.invitee_id = $1)
         AND fts.status IN ('PENDING', 'ACCEPTED')
         AND (fts.status = 'ACCEPTED' OR fts.scheduled_at > NOW())
       ORDER BY fts.scheduled_at ASC
       LIMIT 100`,
      [selfId],
    );

    // Shaped from the caller's point of view, so mobile never has to figure
    // out which side of the row it's on.
    const sessions = sessionsRes.rows.map((row) => {
      const isCreator = row.creator_id === selfId;
      return {
        id:              row.id,
        scheduledAt:     row.scheduled_at,
        durationMinutes: row.duration_minutes,
        status:          row.status,
        isCreator,
        partnerUserId:   isCreator ? row.invitee_id : row.creator_id,
        partnerUsername: isCreator ? row.invitee_username : row.creator_username,
        selfTaskId:      isCreator ? row.creator_task_id : row.invitee_task_id,
        partnerTaskId:   isCreator ? row.invitee_task_id : row.creator_task_id,
        graceMinutes:    GRACE_MINUTES,
        earlyStartMinutes: EARLY_START_MINUTES,
      };
    });

    res.json({ sessions });
  } catch (err) {
    console.error("FOCUS_TOGETHER_LIST_ERROR:", err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post("/api/focus-together/sessions/:id/accept", requireAuth, mutationLimiter, async (req, res) => {
  const sessionId = parsePositiveInt(req.params.id);
  const externalId = req.auth.userId;

  if (!sessionId) return res.status(400).json({ error: "INVALID_SESSION_ID" });

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (!selfRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    // Accepting is only valid while the invite is still in the future and the
    // two are still friends — an unfriended user shouldn't be able to lock
    // someone into a session by answering an old invite.
    const updateRes = await pool.query(
      `UPDATE focus_together_sessions SET status = 'ACCEPTED', responded_at = NOW()
       WHERE id = $1 AND invitee_id = $2 AND status = 'PENDING'
         AND scheduled_at > NOW()
         AND EXISTS (
           SELECT 1 FROM friendships
           WHERE status = 'ACCEPTED'
             AND ((requester_id = creator_id AND addressee_id = invitee_id)
               OR (requester_id = invitee_id AND addressee_id = creator_id))
         )
       RETURNING creator_id`,
      [sessionId, selfId],
    );
    if (!updateRes.rows.length) return res.status(404).json({ error: "INVITE_NOT_FOUND" });

    const selfUsername = (await pool.query("SELECT username FROM users WHERE id = $1", [selfId])).rows[0]?.username ?? "Your friend";
    sendExpoPushToUser(updateRes.rows[0].creator_id, {
      title: "Focus Together confirmed",
      body: `${selfUsername} accepted your Focus Together invite.`,
      data: { type: "focus_together_accepted", id: sessionId },
    }).catch(() => {});

    res.json({ success: true });
  } catch (err) {
    console.error("FOCUS_TOGETHER_ACCEPT_ERROR:", err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post("/api/focus-together/sessions/:id/decline", requireAuth, mutationLimiter, async (req, res) => {
  const sessionId = parsePositiveInt(req.params.id);
  const externalId = req.auth.userId;

  if (!sessionId) return res.status(400).json({ error: "INVALID_SESSION_ID" });

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (!selfRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const updateRes = await pool.query(
      `UPDATE focus_together_sessions SET status = 'DECLINED', responded_at = NOW()
       WHERE id = $1 AND invitee_id = $2 AND status = 'PENDING'
       RETURNING id`,
      [sessionId, selfId],
    );
    if (!updateRes.rows.length) return res.status(404).json({ error: "INVITE_NOT_FOUND" });

    res.json({ success: true });
  } catch (err) {
    console.error("FOCUS_TOGETHER_DECLINE_ERROR:", err.message);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/api/focus-together/sessions/:id", requireAuth, mutationLimiter, async (req, res) => {
  const sessionId = parsePositiveInt(req.params.id);
  const externalId = req.auth.userId;

  if (!sessionId) return res.status(400).json({ error: "INVALID_SESSION_ID" });

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (!selfRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const updateRes = await pool.query(
      `UPDATE focus_together_sessions SET status = 'CANCELLED'
       WHERE id = $1 AND (creator_id = $2 OR invitee_id = $2) AND status IN ('PENDING', 'ACCEPTED')
       RETURNING creator_id, invitee_id, status`,
      [sessionId, selfId],
    );
    if (!updateRes.rows.length) return res.status(404).json({ error: "SESSION_NOT_FOUND" });

    const { creator_id, invitee_id } = updateRes.rows[0];
    const partnerId = creator_id === selfId ? invitee_id : creator_id;
    sendExpoPushToUser(partnerId, {
      title: "Focus Together cancelled",
      body: "Your scheduled session was cancelled.",
      data: { type: "focus_together_cancelled", id: sessionId },
    }).catch(() => {});

    res.json({ success: true });
  } catch (err) {
    console.error("FOCUS_TOGETHER_CANCEL_ERROR:", err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
