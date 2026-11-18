const express = require("express");
const pool = require("../lib/db.js");
const { requireAuth } = require("../lib/auth.js");
const { mutationLimiter } = require("../lib/rateLimiters.js");
const { sendExpoPushToUser } = require("../lib/push.js");
const { VALID_DURATIONS } = require("../lib/validation.js");
const {
  GRACE_MINUTES, EARLY_START_MINUTES, MAX_REROLLS, REROLL_CUTOFF_MINUTES, START_LOCK_MINUTES,
} = require("../lib/focusTogetherRules.js");
const { pickFocusTask } = require("../lib/focusTogetherTasks.js");
const { captureException } = require("../analytics.js");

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
    return res.status(400).json({ error: "Duration must be 5, 10, 15, 20, 30, 45, 60, 90, or 120 minutes" });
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
    captureException(err, externalId, { context: "route_focus_together_schedule" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.get("/api/focus-together/sessions", requireAuth, async (req, res) => {
  const externalId = req.auth.userId;
  try {
    // The database's clock rides along so the app can count down against the same
    // clock the server checks a start against, however wrong the phone's is.
    const selfRes = await pool.query("SELECT id, NOW() AS server_now FROM users WHERE external_id = $1", [externalId]);
    if (!selfRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const sessionsRes = await pool.query(
      `SELECT fts.id, fts.scheduled_at, fts.duration_minutes, fts.status,
              fts.creator_id, fts.invitee_id,
              fts.creator_task_id, fts.invitee_task_id,
              fts.skill_name, fts.task_title, fts.reroll_count,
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
        // The shared assignment. Null until the invite is accepted.
        skillName:       row.skill_name,
        taskTitle:       row.task_title,
        rerollsLeft:     Math.max(0, MAX_REROLLS - row.reroll_count),
        rerollCutoffMinutes: REROLL_CUTOFF_MINUTES,
        startLockMinutes: START_LOCK_MINUTES,
      };
    });

    // The app has no over-the-air updates, so a bug in starting by itself would stay
    // on people's phones until an App Store review clears. Setting
    // FOCUS_TOGETHER_AUTOSTART=false on the server turns it off for everyone at once;
    // the Begin button keeps working.
    const autoStartEnabled = process.env.FOCUS_TOGETHER_AUTOSTART !== "false";

    res.json({ sessions, serverNow: selfRes.rows[0].server_now, autoStartEnabled });
  } catch (err) {
    console.error("FOCUS_TOGETHER_LIST_ERROR:", err.message);
    captureException(err, externalId, { context: "route_focus_together_list" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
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
    // The session's skill and task are picked here, once, so both people see the
    // same assignment for the whole wait and the server, not either phone, owns it.
    const { skillName, taskTitle } = pickFocusTask();
    const updateRes = await pool.query(
      `UPDATE focus_together_sessions
       SET status = 'ACCEPTED', responded_at = NOW(), skill_name = $3, task_title = $4
       WHERE id = $1 AND invitee_id = $2 AND status = 'PENDING'
         AND scheduled_at > NOW()
         AND EXISTS (
           SELECT 1 FROM friendships
           WHERE status = 'ACCEPTED'
             AND ((requester_id = creator_id AND addressee_id = invitee_id)
               OR (requester_id = invitee_id AND addressee_id = creator_id))
         )
       RETURNING creator_id`,
      [sessionId, selfId, skillName, taskTitle],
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
    captureException(err, externalId, { context: "route_focus_together_accept" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// Either person can re-roll the shared skill and task, within a few limits (see
// focusTogetherRules.js). Every rule is a condition of one UPDATE, so the checks and
// the change happen together: two people re-rolling at the same moment can't both
// squeeze past the cap, and a re-roll can't land between the other person's
// session being started and its skill being read.
router.post("/api/focus-together/sessions/:id/reroll", requireAuth, mutationLimiter, async (req, res) => {
  const sessionId = parsePositiveInt(req.params.id);
  const externalId = req.auth.userId;

  if (!sessionId) return res.status(400).json({ error: "INVALID_SESSION_ID" });

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (!selfRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const currentRes = await pool.query(
      "SELECT skill_name FROM focus_together_sessions WHERE id = $1 AND (creator_id = $2 OR invitee_id = $2)",
      [sessionId, selfId],
    );
    if (!currentRes.rows.length) return res.status(404).json({ error: "SESSION_NOT_FOUND" });

    const { skillName, taskTitle } = pickFocusTask(currentRes.rows[0].skill_name);
    const updateRes = await pool.query(
      `UPDATE focus_together_sessions
       SET skill_name = $3, task_title = $4, reroll_count = reroll_count + 1
       WHERE id = $1 AND (creator_id = $2 OR invitee_id = $2)
         AND status = 'ACCEPTED'
         AND creator_task_id IS NULL AND invitee_task_id IS NULL
         AND reroll_count < $5
         AND scheduled_at > NOW() + make_interval(mins => $6)
       RETURNING creator_id, invitee_id, reroll_count`,
      [sessionId, selfId, skillName, taskTitle, MAX_REROLLS, REROLL_CUTOFF_MINUTES],
    );
    if (!updateRes.rows.length) {
      return res.status(409).json({ error: "REROLL_NOT_AVAILABLE", message: "This session can't be re-rolled any more." });
    }

    const { creator_id: creatorId, invitee_id: inviteeId, reroll_count: rerollCount } = updateRes.rows[0];
    const partnerId = creatorId === selfId ? inviteeId : creatorId;
    const selfUsername = (await pool.query("SELECT username FROM users WHERE id = $1", [selfId])).rows[0]?.username ?? "Your friend";
    sendExpoPushToUser(partnerId, {
      title: "Focus Together changed",
      body: `${selfUsername} re-rolled it: ${taskTitle} (${skillName}).`,
      data: { type: "focus_together_rerolled", id: sessionId },
    }).catch(() => {});

    res.json({ skillName, taskTitle, rerollsLeft: Math.max(0, MAX_REROLLS - rerollCount) });
  } catch (err) {
    console.error("FOCUS_TOGETHER_REROLL_ERROR:", err.message);
    captureException(err, externalId, { context: "route_focus_together_reroll" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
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
    captureException(err, externalId, { context: "route_focus_together_decline" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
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
       RETURNING creator_id, invitee_id, creator_task_id, invitee_task_id, status`,
      [sessionId, selfId],
    );
    if (!updateRes.rows.length) return res.status(404).json({ error: "SESSION_NOT_FOUND" });

    const { creator_id, invitee_id, creator_task_id, invitee_task_id } = updateRes.rows[0];
    const partnerId = creator_id === selfId ? invitee_id : creator_id;
    const partnerTaskId = creator_id === selfId ? invitee_task_id : creator_task_id;
    // A friend who has already started is in the middle of their session, which this
    // does not touch. A "cancelled" notice then would only confuse them.
    if (!partnerTaskId) {
      sendExpoPushToUser(partnerId, {
        title: "Focus Together cancelled",
        body: "Your scheduled session was cancelled.",
        data: { type: "focus_together_cancelled", id: sessionId },
      }).catch(() => {});
    }

    res.json({ success: true });
  } catch (err) {
    console.error("FOCUS_TOGETHER_CANCEL_ERROR:", err.message);
    captureException(err, externalId, { context: "route_focus_together_cancel" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

module.exports = router;
