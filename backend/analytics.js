const { PostHog } = require("posthog-node");



const POSTHOG_API_KEY = process.env.POSTHOG_API_KEY;
const POSTHOG_HOST    = process.env.POSTHOG_HOST || "https://eu.i.posthog.com";

// Deleting needs its own key: the one that sends events cannot delete anything.
const POSTHOG_PERSONAL_API_KEY = process.env.POSTHOG_PERSONAL_API_KEY;
const POSTHOG_PROJECT_ID       = process.env.POSTHOG_PROJECT_ID;
const POSTHOG_API_HOST         = process.env.POSTHOG_API_HOST || "https://eu.posthog.com";
const DELETION_TIMEOUT_MS      = 5000;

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

// Asks PostHog to remove a person and their events. It never throws, so a PostHog
// outage cannot stop someone from deleting their account.
async function deletePerson(externalId) {
  if (!POSTHOG_PERSONAL_API_KEY || !POSTHOG_PROJECT_ID) {
    console.warn("[analytics] deletion is not configured, so the events were kept");
    return;
  }

  try {
    // Events still waiting to be sent must arrive before the request to delete them.
    if (client) await client.flush();

    const response = await fetch(`${POSTHOG_API_HOST}/api/projects/${POSTHOG_PROJECT_ID}/persons/bulk_delete/`, {
      method:  "POST",
      headers: { Authorization: `Bearer ${POSTHOG_PERSONAL_API_KEY}`, "Content-Type": "application/json" },
      body:    JSON.stringify({ distinct_ids: [externalId], delete_events: true }),
      signal:  AbortSignal.timeout(DELETION_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`PostHog answered ${response.status}`);
  } catch (err) {
    // The log has the ID so it can be deleted by hand. The error report leaves it
    // out, because sending it would create the person again.
    console.error(`[analytics] could not delete the events of ${externalId}:`, err.message);
    captureException(err, undefined, { context: "analytics_person_delete" });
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
  deletePerson,
  shutdownAnalytics,
  analyticsEnabled: Boolean(client),
  // Exported for tests: this guard is the only thing standing between a future
  // careless `trackEvent` call and shipping someone's private task titles.
  assertNoUserContent,
};
