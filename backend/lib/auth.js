const { verifyToken } = require("@clerk/backend");
const pool = require("./db.js");
const { captureException } = require("../analytics.js");

// ── Auth middleware ───────────────────────────────────────────────────────────
// Verifies the Clerk JWT from the Authorization header and attaches the
// authenticated user's Clerk ID to req.auth.userId.
// Every protected route uses req.auth.userId instead of trusting the client.
//
// It also turns banned accounts away. The ban used to be checked only when the app
const BANNED_MESSAGE = "Your account has been banned.";

const requireAuth = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "UNAUTHORIZED" });
  }
  try {
    const payload = await verifyToken(header.slice(7), {
      secretKey: process.env.CLERK_SECRET_KEY,
      clockSkewInMs: 60000,
    });
    req.auth = { userId: payload.sub };
  } catch (tokenError) {
    console.error("[AUTH] Token verification failed:", tokenError.message);
    
    const isSecretKeyBroken = tokenError.reason === "secret-key-invalid";
    captureException(tokenError, undefined, {
      context: isSecretKeyBroken ? "auth_secret_key_invalid" : "auth_token_invalid",
    });
    return res.status(401).json({ error: "INVALID_TOKEN" });
  }

  if (req.allowBanned) return next();

  try {
    const accountResult = await pool.query(
      "SELECT is_banned, ban_reason FROM users WHERE external_id = $1",
      [req.auth.userId],
    );
  
    const account = accountResult.rows[0];
    if (account?.is_banned) {
      return res.status(403).json({ error: "USER_BANNED", reason: account.ban_reason || BANNED_MESSAGE });
    }
  } catch (databaseError) {
    console.error("[AUTH] Ban check failed:", databaseError.message);
    captureException(databaseError, req.auth.userId, { context: "auth_ban_check" });
    return res.status(500).json({ error: "DATABASE_ERROR" });
  }

  next();
};

const requireAdminToken = (req, res, next) => {
  const token = req.headers['x-admin-token']
  if (!token || token !== process.env.ADMIN_SECRET) {
    return res.status(403).json({ error: 'FORBIDDEN' })
  }
  next()
}

const requireAdmin = async (req, res, next) => {
  try {
    const adminCheckResult = await pool.query(
      "SELECT is_admin FROM users WHERE external_id = $1",
      [req.auth.userId],
    );
    if (!adminCheckResult.rows[0]?.is_admin)
      return res.status(403).json({ error: "FORBIDDEN" });
    next();
  } catch {
    return res.status(500).json({ error: "DATABASE_ERROR" });
  }
};

module.exports = { verifyToken, requireAuth, requireAdminToken, requireAdmin };
