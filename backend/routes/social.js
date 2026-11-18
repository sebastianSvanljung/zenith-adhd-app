const express = require("express");
const pool = require("../lib/db.js");
const { requireAuth } = require("../lib/auth.js");
const { mutationLimiter, searchLimiter } = require("../lib/rateLimiters.js");
const { isReservedUsername, isValidUsernameFormat } = require("../lib/validation.js");
const { generateInviteCode } = require("../lib/inviteCode.js");
const { captureException } = require("../analytics.js");

const router = express.Router();

// Uniform across every tier: an anti-spam cap, not a monetization lever.
const MAX_PENDING_REQUESTS = 50;

// Friendships are stored one row per direction that was ever requested, so
// "are they friends" has to look at both orderings of the pair. Without this,
// redeeming the code of someone who had already accepted *your* request would
// slip past the reverse-pending check and create a second, parallel row.
async function areAlreadyFriends(userA, userB) {
  const result = await pool.query(
    `SELECT 1 FROM friendships
     WHERE status = 'ACCEPTED'
       AND ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))`,
    [userA, userB],
  );
  return result.rows.length > 0;
}

router.patch("/api/username", requireAuth, mutationLimiter, async (req, res) => {
  const { username } = req.body;
  const externalId = req.auth.userId;

  if (!isValidUsernameFormat(username)) {
    return res.status(400).json({ error: "INVALID_USERNAME_FORMAT" });
  }
  if (isReservedUsername(username)) {
    return res.status(400).json({ error: "USERNAME_RESERVED" });
  }

  try {
    const existingRes = await pool.query(
      "SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND external_id != $2",
      [username, externalId],
    );
    if (existingRes.rows.length > 0) {
      return res.status(409).json({ error: "USERNAME_TAKEN" });
    }

    const updateRes = await pool.query(
      "UPDATE users SET username = $1, has_set_username = true WHERE external_id = $2 RETURNING id, username",
      [username, externalId],
    );
    if (updateRes.rows.length === 0) {
      return res.status(404).json({ error: "USER_NOT_FOUND" });
    }

    res.json({ username: updateRes.rows[0].username });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "USERNAME_TAKEN" });
    }
    console.error("SET_USERNAME_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_set_username" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.get("/api/users/search", requireAuth, searchLimiter, async (req, res) => {
  const query = (req.query.q || "").trim();
  const externalId = req.auth.userId;

  if (query.length < 2) {
    return res.json([]);
  }

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (selfRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const resultsRes = await pool.query(
      `SELECT users.id, users.username, users.level,
              friendships.status AS friendship_status,
              friendships.requester_id = $1 AS requested_by_me
       FROM users
       LEFT JOIN friendships
         ON (friendships.requester_id = $1 AND friendships.addressee_id = users.id)
         OR (friendships.addressee_id = $1 AND friendships.requester_id = users.id)
       WHERE users.has_set_username = true
         AND users.id != $1
         AND LOWER(users.username) LIKE LOWER($2) || '%'
       ORDER BY users.username ASC
       LIMIT 20`,
      [selfId, query],
    );

    res.json(resultsRes.rows);
  } catch (err) {
    console.error("USER_SEARCH_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_user_search" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.post("/api/friends/request", requireAuth, mutationLimiter, async (req, res) => {
  const { userId: targetId } = req.body;
  const externalId = req.auth.userId;

  if (!targetId) return res.status(400).json({ error: "MISSING_USER_ID" });

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (selfRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    if (String(selfId) === String(targetId)) {
      return res.status(400).json({ error: "CANNOT_FRIEND_SELF" });
    }

    const targetRes = await pool.query(
      "SELECT id FROM users WHERE id = $1 AND has_set_username = true",
      [targetId],
    );
    if (targetRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });

    if (await areAlreadyFriends(selfId, targetId)) {
      return res.status(409).json({ error: "ALREADY_FRIENDS" });
    }

    const reverseRes = await pool.query(
      `UPDATE friendships SET status = 'ACCEPTED'
       WHERE requester_id = $1 AND addressee_id = $2 AND status = 'PENDING'
       RETURNING id, status`,
      [targetId, selfId],
    );
    if (reverseRes.rows.length > 0) {
      return res.json(reverseRes.rows[0]);
    }

    const pendingCountRes = await pool.query(
      "SELECT COUNT(*) AS count FROM friendships WHERE requester_id = $1 AND status = 'PENDING'",
      [selfId]
    );

    if (parseInt(pendingCountRes.rows[0].count) >= MAX_PENDING_REQUESTS) {
      return res.status(429).json({ error: "TOO_MANY_PENDING_REQUESTS" });
    }

    const insertRes = await pool.query(
      `INSERT INTO friendships (requester_id, addressee_id, status)
       VALUES ($1, $2, 'PENDING')
       ON CONFLICT (requester_id, addressee_id) DO NOTHING
       RETURNING id, status`,
      [selfId, targetId],
    );
    if (insertRes.rows.length === 0) {
      return res.status(409).json({ error: "REQUEST_ALREADY_EXISTS" });
    }

    res.status(201).json(insertRes.rows[0]);
  } catch (err) {
    console.error("FRIEND_REQUEST_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_friend_request" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ── Invite codes — an alternative to username search for adding a friend ──
// A short per-user code, generated once and reused after that (not
// regenerated on every request), meant to be shared outside the app — a
// text message, any share sheet — and redeemed by whoever receives it, so
// neither side has to know or correctly recall the other's exact username.
router.get("/api/friends/invite-code", requireAuth, async (req, res) => {
  const externalId = req.auth.userId;
  try {
    const userRes = await pool.query(
      "SELECT id, invite_code FROM users WHERE external_id = $1",
      [externalId],
    );
    if (!userRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const { id: userId, invite_code: existingCode } = userRes.rows[0];

    if (existingCode) return res.json({ code: existingCode });

    // Codes are unique (invite_code has a UNIQUE constraint), so a collision
    // is possible but rare — retry with a fresh code rather than trusting
    // randomness alone, same defensive pattern as any generated-id scheme.
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateInviteCode();
      try {
        await pool.query("UPDATE users SET invite_code = $1 WHERE id = $2", [candidate, userId]);
        return res.json({ code: candidate });
      } catch (err) {
        if (err.code !== "23505") throw err; // not a unique-violation — a real error, don't swallow it
        // collision on this candidate — loop and try another
      }
    }
    throw new Error("Could not generate a unique invite code after 5 attempts");
  } catch (err) {
    console.error("INVITE_CODE_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_invite_code" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.post("/api/friends/redeem-invite", requireAuth, mutationLimiter, async (req, res) => {
  const { code } = req.body;
  const externalId = req.auth.userId;

  if (!code || typeof code !== "string") {
    return res.status(400).json({ error: "INVALID_CODE" });
  }

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (!selfRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const ownerRes = await pool.query(
      "SELECT id, username FROM users WHERE invite_code = $1",
      [code.trim().toUpperCase()],
    );
    if (!ownerRes.rows.length) return res.status(404).json({ error: "CODE_NOT_FOUND" });
    const ownerId = ownerRes.rows[0].id;

    if (String(ownerId) === String(selfId)) {
      return res.status(400).json({ error: "CANNOT_FRIEND_SELF" });
    }

    if (await areAlreadyFriends(selfId, ownerId)) {
      return res.status(409).json({ error: "ALREADY_FRIENDS" });
    }

    // Same reverse-pending auto-accept as /api/friends/request — if the
    // code's owner already sent *you* a pending request, redeeming their
    // code completes it instead of creating a second parallel row.
    const reverseRes = await pool.query(
      `UPDATE friendships SET status = 'ACCEPTED'
       WHERE requester_id = $1 AND addressee_id = $2 AND status = 'PENDING'
       RETURNING id, status`,
      [ownerId, selfId],
    );
    if (reverseRes.rows.length > 0) {
      return res.json({ ...reverseRes.rows[0], username: ownerRes.rows[0].username });
    }

    const pendingCountRes = await pool.query(
      "SELECT COUNT (*) AS count FROM friendships WHERE requester_id = $1 AND status = 'PENDING'",
      [selfId]
    );


    if (parseInt(pendingCountRes.rows[0].count) >= MAX_PENDING_REQUESTS) {
      return res.status(429).json({ error: "TOO_MANY_PENDING_REQUESTS" });
    }

    const insertRes = await pool.query(
      `INSERT INTO friendships (requester_id, addressee_id, status)
       VALUES ($1, $2, 'PENDING')
       ON CONFLICT (requester_id, addressee_id) DO NOTHING
       RETURNING id, status`,
      [selfId, ownerId],
    );
    if (insertRes.rows.length === 0) {
      return res.status(409).json({ error: "REQUEST_ALREADY_EXISTS" });
    }

    res.status(201).json({ ...insertRes.rows[0], username: ownerRes.rows[0].username });
  } catch (err) {
    console.error("REDEEM_INVITE_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_redeem_invite" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// Public, no auth — this is the acquisition invite link (tamiroapp.org/invite/:code),
// meant for someone who doesn't have the app yet and can't sign in to redeem
// anything. Separate purpose from redeem-invite above even though it reads the
// same invite_code column: that route connects two existing users as friends,
// this one just tells the website landing page whether a code is real and
// counts the open. No payout, no reward — see project decision: a reward-
// motivated invite reads as an affiliate link to a cold recipient, which hurts
// the exact organic/credibility-based channel this app relies on pre-traction.
router.get("/api/invite/:code", searchLimiter, async (req, res) => {
  const { code } = req.params;
  if (!code || typeof code !== "string") {
    return res.status(400).json({ error: "INVALID_CODE" });
  }

  try {
    const ownerRes = await pool.query(
      `UPDATE users SET invite_link_clicks = invite_link_clicks + 1
       WHERE invite_code = $1
       RETURNING username`,
      [code.trim().toUpperCase()],
    );
    if (!ownerRes.rows.length) return res.status(404).json({ error: "CODE_NOT_FOUND" });

    res.json({ valid: true, inviterUsername: ownerRes.rows[0].username });
  } catch (err) {
    console.error("INVITE_LANDING_ERROR:", err.message);
    captureException(err, undefined, { context: "route_social_invite_landing" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.post("/api/friends/:id/accept", requireAuth, mutationLimiter, async (req, res) => {
  const { id } = req.params;
  const externalId = req.auth.userId;

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (selfRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const updateRes = await pool.query(
      `UPDATE friendships SET status = 'ACCEPTED'
       WHERE id = $1 AND addressee_id = $2 AND status = 'PENDING'
       RETURNING id`,
      [id, selfId],
    );
    if (updateRes.rows.length === 0) {
      return res.status(404).json({ error: "REQUEST_NOT_FOUND" });
    }

    res.json({ success: true });
  } catch (err) {
    console.error("FRIEND_ACCEPT_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_friend_accept" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.post("/api/friends/:id/decline", requireAuth, mutationLimiter, async (req, res) => {
  const { id } = req.params;
  const externalId = req.auth.userId;

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (selfRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const deleteRes = await pool.query(
      `DELETE FROM friendships
       WHERE id = $1 AND addressee_id = $2 AND status = 'PENDING'
       RETURNING id`,
      [id, selfId],
    );
    if (deleteRes.rows.length === 0) {
      return res.status(404).json({ error: "REQUEST_NOT_FOUND" });
    }

    res.json({ success: true });
  } catch (err) {
    console.error("FRIEND_DECLINE_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_friend_decline" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.delete("/api/friends/:id", requireAuth, mutationLimiter, async (req, res) => {
  const { id } = req.params;
  const externalId = req.auth.userId;

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (selfRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const deleteRes = await pool.query(
      `DELETE FROM friendships
       WHERE id = $1 AND (requester_id = $2 OR addressee_id = $2) AND status = 'ACCEPTED'
       RETURNING id`,
      [id, selfId],
    );
    if (deleteRes.rows.length === 0) {
      return res.status(404).json({ error: "FRIENDSHIP_NOT_FOUND" });
    }

    res.json({ success: true });
  } catch (err) {
    console.error("UNFRIEND_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_unfriend" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.get("/api/friends", requireAuth, async (req, res) => {
  const externalId = req.auth.userId;

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (selfRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const friendsRes = await pool.query(
      `SELECT friendships.id, friendships.status, friendships.requester_id,
              CASE WHEN friendships.requester_id = $1 THEN addressee.id ELSE requester.id END AS "userId",
              CASE WHEN friendships.requester_id = $1 THEN addressee.username ELSE requester.username END AS username,
              CASE WHEN friendships.requester_id = $1 THEN addressee.level ELSE requester.level END AS level
       FROM friendships
       JOIN users AS requester ON requester.id = friendships.requester_id
       JOIN users AS addressee ON addressee.id = friendships.addressee_id
       WHERE friendships.requester_id = $1 OR friendships.addressee_id = $1`,
      [selfId],
    );

    const accepted = friendsRes.rows.filter(row => row.status === "ACCEPTED");
    const incoming = friendsRes.rows.filter(row => row.status === "PENDING" && row.requester_id !== selfId);
    const outgoing = friendsRes.rows.filter(row => row.status === "PENDING" && row.requester_id === selfId);

    res.json({ friends: accepted, incoming_requests: incoming, outgoing_requests: outgoing });
  } catch (err) {
    console.error("FRIENDS_LIST_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_friends_list" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

router.get("/api/leaderboard/weekly", requireAuth, async (req, res) => {
  const externalId = req.auth.userId;

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (selfRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const leaderboardRes = await pool.query(
      `WITH friend_ids AS (
         SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END AS id
         FROM friendships
         WHERE status = 'ACCEPTED' AND (requester_id = $1 OR addressee_id = $1)
         UNION
         SELECT $1
       )
       SELECT users.id, users.username, users.level,
              COUNT(daily_stats.date) FILTER (WHERE daily_stats.focus_minutes > 0) AS active_days
       FROM friend_ids
       JOIN users ON users.id = friend_ids.id
       LEFT JOIN daily_stats
         ON daily_stats.user_id = friend_ids.id
         AND daily_stats.date >= date_trunc('week', NOW())::date
       GROUP BY users.id, users.username, users.level
       ORDER BY active_days DESC`,
      [selfId],
    );

    res.json(leaderboardRes.rows.map(row => ({
      id:          row.id,
      username:    row.username,
      level:       row.level,
      active_days: parseInt(row.active_days, 10),
      is_self:     row.id === selfId,
    })));
  } catch (err) {
    console.error("LEADERBOARD_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_leaderboard_weekly" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// Marks every unacknowledged win as seen in one call, not just the latest —
// if someone wins two weeks running without opening the app, they get one
// celebration for the most recent win, not a backlog of stacked modals.
router.post("/api/leaderboard/acknowledge-win", requireAuth, mutationLimiter, async (req, res) => {
  const externalId = req.auth.userId;

  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (selfRes.rows.length === 0) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    await pool.query(
      `UPDATE leaderboard_rewards SET acknowledged_at = NOW()
       WHERE user_id = $1 AND acknowledged_at IS NULL`,
      [selfId],
    );

    res.json({ success: true });
  } catch (err) {
    console.error("LEADERBOARD_ACKNOWLEDGE_ERROR:", err.message);
    captureException(err, externalId, { context: "route_social_leaderboard_acknowledge_win" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

module.exports = router;
