const { PostHog } = require("posthog-node");



const POSTHOG_API_KEY = process.env.POSTHOG_API_KEY;
const POSTHOG_HOST    = process.env.POSTHOG_HOST || "https://eu.i.posthog.com";

const client = POSTHOG_API_KEY
  ? new PostHog(POSTHOG_API_KEY, { host: POSTHOG_HOST, flushAt: 20, flushInterval: 10000 })
  : null;


const BANNED_KEY_FRAGMENTS = [
  "title", "name", "email", "note", "description", "content",
  "message", "body", "text", "label", "comment",
];


const MAX_STRING_LENGTH = 64;

const ALLOWED_KEYS = new Set(["context"]);

function assertNoUserContent(properties, path = "") {
  for (const [key, value] of Object.entries(properties)) {
    const fullPath = path ? `${path}.${key}` : key;
    const lowerKey = key.toLowerCase();

    if (!ALLOWED_KEYS.has(lowerKey) && BANNED_KEY_FRAGMENTS.some(fragment => lowerKey.includes(fragment))) {
      throw new Error(`analytics: refusing to send user-authored field "${fullPath}"`);
    }
    if (typeof value === "string" && value.length > MAX_STRING_LENGTH) {
      throw new Error(
        `analytics: refusing to send "${fullPath}" — ${value.length} chars looks like free text, not an identifier`,
      );
    }
    // Nested objects would otherwise smuggle a title straight past the key check.
    if (value && typeof value === "object") {
      assertNoUserContent(value, fullPath);
    }
  }
}

function track(externalId, event, properties = {}) {
  if (!client || !externalId) return;
  try {
    assertNoUserContent(properties);
    client.capture({ distinctId: externalId, event, properties });
  } catch (err) {
    console.error("[analytics] capture failed:", err.message);
  }
}

function identify(externalId, traits = {}) {
  if (!client || !externalId) return;
  try {
    assertNoUserContent(traits);
    client.identify({ distinctId: externalId, properties: traits });
  } catch (err) {
    console.error("[analytics] identify failed:", err.message);
  }
}

/**
 * Reports an error to PostHog's error tracking. Used both for backend
 * exceptions and for client (mobile/website) errors relayed through
 * /api/client-error — the client never talks to PostHog directly, so this
 * function is the single place error data actually leaves the server.
 *
 * @param {Error}  error       The exception itself. Its message/stack are
 *                             inherent free text and are not run through
 *                             assertNoUserContent — sanitizing arbitrary
 *                             stack traces generically isn't possible, and
 *                             that's standard practice for error tracking.
 * @param {string} [externalId] Clerk user ID, when known — many client
 *                              errors happen before a session exists.
 * @param {object} [properties] Our own controlled context (platform, screen,
 *                              app version) — held to the same no-free-text
 *                              standard as regular event properties.
 */
function captureException(error, externalId, properties = {}) {
  if (!client) return;
  try {
    assertNoUserContent(properties);
    client.captureException(error, externalId || undefined, properties);
  } catch (err) {
    console.error("[analytics] captureException failed:", err.message);
  }
}

async function shutdownAnalytics() {
  if (!client) return;
  try {
    await client.shutdown();
  } catch { /* nothing useful to do while the process is exiting */ }
}

module.exports = {
  track,
  identify,
  captureException,
  shutdownAnalytics,
  analyticsEnabled: Boolean(client),
  // Exported for tests: this guard is the only thing standing between a future
  // careless `trackEvent` call and shipping someone's private task titles.
  assertNoUserContent,
};
