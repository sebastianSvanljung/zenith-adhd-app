require("dotenv").config();

// ── Startup env validation ────────────────────────────────────────────────────
// Catch missing required variables before any request is served.
// In production this exits the process immediately with a clear error.
const REQUIRED_ENV = [
  "DATABASE_URL",
  "CLERK_SECRET_KEY",
  "FRONTEND_URL",
  "ALLOWED_ORIGINS",
  "VAPID_EMAIL",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
  "ADMIN_SECRET",
  "RESEND_API_KEY",
];
const missing = REQUIRED_ENV.filter((envKey) => !process.env[envKey]);
if (missing.length > 0) {
  if (process.env.NODE_ENV === "production") {
    console.error("[STARTUP] Missing required env vars:", missing.join(", "));
    process.exit(1);
  } else {
    console.warn("[STARTUP] Missing env vars (non-fatal in dev):", missing.join(", "));
  }
}

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const pool = require("./lib/db.js");
const { globalLimiter } = require("./lib/rateLimiters.js");
const { runMigrations } = require("./db/migrations.js");
const { captureException, shutdownAnalytics } = require("./analytics.js");

const app = express();

// Tell Express to trust the X-Forwarded-For header from the first proxy hop.
// Without this, rate limiting keys off the proxy IP (127.0.0.1) and treats
// the entire internet as a single client — making rate limits useless.
app.set("trust proxy", 1);

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "")
  .split(",").map(rawOrigin => rawOrigin.trim()).filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
    callback(new Error(`CORS blocked: ${origin}`));
  },
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Admin-Token"],
  credentials: true,
}));

// Security headers — HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, etc.
// CSP disabled here; configure separately once all asset origins are locked down.
app.use(helmet({ contentSecurityPolicy: false }));

app.use(globalLimiter);

const { revenuecatWebhookRouter } = require("./routes/webhooks.js");

app.use(express.json());

app.use(revenuecatWebhookRouter);

if (process.env.NODE_ENV !== "production") {
  app.use((req, res, next) => {
    console.log(`${req.method} ${req.path}`);
    next();
  });
}


// Bootstraps/updates the schema on startup — guarded so requiring this file
// as a module (tests) never touches the live database.
if (require.main === module) {
  runMigrations(pool);
}



app.use(require("./routes/users.js"));
app.use(require("./routes/tasks.js"));
app.use(require("./routes/taskTemplates.js"));
app.use(require("./routes/achievements.js"));
app.use(require("./routes/subscription.js"));
app.use(require("./routes/misc.js"));
app.use(require("./routes/stats.js"));
app.use(require("./routes/shop.js"));
app.use(require("./routes/admin.js"));
app.use(require("./routes/realtime.js"));
app.use(require("./routes/presence.js"));
app.use(require("./routes/social.js"));
app.use(require("./routes/focusTogether.js"));
app.use(require("./routes/pushSubscriptions.js"));
app.use(require("./routes/clientError.js"));

// Guarded so requiring this file as a module (tests) never starts real cron jobs.
if (require.main === module) require("./cron").registerCronJobs();

app.use(require("./routes/contact.js"));
app.use(require("./routes/emailSubscribe.js"));

// ── Global error safety net ──────────────────────────────────────────────────
// Every route already wraps its own logic in try/catch and sends its own
// response, so this rarely fires from a route directly — it exists for
// anything genuinely unanticipated: an Express-level error (e.g. malformed
// JSON body), or a future route that forgets its own try/catch. Last
// app.use(), after every route, so Express only reaches it when nothing else
// already handled the request.
app.use((err, req, res, next) => {
  console.error("[UNHANDLED]", err);
  captureException(err, req.auth?.userId, { context: "express_error_middleware" });
  if (res.headersSent) return next(err);
  res.status(500).json({ error: "INTERNAL_ERROR" });
});

// Catches anything outside the request/response cycle entirely — a promise
// that rejects with nobody awaiting it (a cron job, a fire-and-forget call),
// or a genuinely uncaught synchronous throw. This is the backstop for "all
// errors possible", not just the ones a route or middleware already expects.
// Guarded the same way cron/listen below are: only the real running process
// registers process-wide handlers, never a test or other file requiring this
// module, which would otherwise double-register them.
if (require.main === module) {
  process.on("unhandledRejection", (reason) => {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    console.error("[UNHANDLED REJECTION]", err);
    captureException(err, undefined, { context: "unhandled_rejection" });
  });

  // Node's own guidance: the process is in an undefined state after an
  // uncaught exception, so this reports it to PostHog and then still exits —
  // Railway restarts the process — rather than limping on unpredictably.
  // shutdownAnalytics() flushes the batched PostHog event before exiting,
  // since a bare process.exit() can kill the process before it actually sends.
  process.on("uncaughtException", (err) => {
    console.error("[UNCAUGHT EXCEPTION]", err);
    captureException(err, undefined, { context: "uncaught_exception" });
    shutdownAnalytics().finally(() => process.exit(1));
  });
}
// ─────────────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`ZENITH ENGINE ONLINE ON PORT ${PORT}`));
}
