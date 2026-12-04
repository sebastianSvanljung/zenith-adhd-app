const express = require("express");
const pool = require("../lib/db.js");
const { requireAuth } = require("../lib/auth.js");
const { presenceMap } = require("../lib/realtime.js");
const { captureException } = require("../analytics.js");

const router = express.Router();

// ── Focus Together ────────────────────────────────────────────────────────────
router.get("/api/presence/friends", requireAuth, async (req, res) => {
  const externalId = req.auth.userId;
  try {
    const selfRes = await pool.query("SELECT id FROM users WHERE external_id = $1", [externalId]);
    if (!selfRes.rows.length) return res.status(404).json({ error: "USER_NOT_FOUND" });
    const selfId = selfRes.rows[0].id;

    const friendsRes = await pool.query(
      `WITH friend_ids AS (
         SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END AS id
         FROM friendships
         WHERE status = 'ACCEPTED' AND (requester_id = $1 OR addressee_id = $1)
       )
       SELECT users.external_id, users.username
       FROM friend_ids
       JOIN users ON users.id = friend_ids.id`,
      [selfId],
    );

    const usernameByExternalId = new Map(friendsRes.rows.map(row => [row.external_id, row.username]));

    
    const sessions = [...presenceMap.entries()]
      .filter(([friendExternalId, entry]) => !entry.paused && usernameByExternalId.has(friendExternalId))
      .map(([friendExternalId, entry]) => ({
        username:  usernameByExternalId.get(friendExternalId),
        skillName: entry.skillName,
        duration:  entry.duration,
        startedAt: entry.startedAt,
        tier:      entry.tier,
      }));

    res.json({ count: sessions.length, sessions });
  } catch (err) {
    console.error("PRESENCE_FRIENDS_ERROR:", err.message);
    captureException(err, externalId, { context: "route_presence_friends" });
    res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

module.exports = router;
