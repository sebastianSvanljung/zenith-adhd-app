// Terms that impersonate Tamiro (or its former name, Zenith) staff or the brand.
// Checked case-insensitively as substrings after stripping separators.
// Unicode homoglyph normalization handles lookalike characters (ᴢenith, z̷ēnith etc.)
const RESERVED_USERNAME_PATTERNS = [

  "tamiro",
  "zenith",

  "admin", "administrator",
  "mod", "moderator", "moderation",
  "staff", "official", "founder", "owner",
  "developer", "sysadmin",
  "verified", "security", "helpdesk", "support",
  "bot", "automod",
  "system",
];

function isReservedUsername(username) {
  // Normalize Unicode to strip homoglyphs (ᴢ → z, é → e etc.)
  const normalized = username
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")   // strip combining diacritics
    .toLowerCase()
    .replace(/[\s_\-\.0@$1!]/g, "");   // strip separators + common leet substitutes
  return RESERVED_USERNAME_PATTERNS.some(pattern =>
    normalized.includes(pattern.replace(/[\s_\-\.]/g, ""))
  );
}

const USERNAME_FORMAT = /^[a-zA-Z0-9_]{3,20}$/;
function isValidUsernameFormat(username) {
  return typeof username === "string" && USERNAME_FORMAT.test(username);
}

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function isValidEmailFormat(email) {
  return typeof email === "string" && email.length <= 320 && EMAIL_FORMAT.test(email);
}

const VALID_DURATIONS = new Set([5, 10, 15, 20, 30, 45, 60, 90, 120]);
const VALID_SKILLS    = new Set([
  "LOGIC FLOW","VITALITY","NUTRITION","ENVIRONMENT","MOMENTUM",
  "LEARNING","LOGISTICS","CREATIVITY","DISCIPLINE","PRESENCE","RECOVERY","RESOLVE",
]);

const VALID_REFLECTION_RATINGS   = new Set([1, 2, 3]);
const MAX_REFLECTION_NOTE_LENGTH = 280;

// Checks the body of a reflection save. The rating and the note are independent
// and both optional, because the app saves the rating the moment it is tapped
// and the note later, on its own. "Sent" is decided with !== undefined rather
// than truthiness, so a note of "" (the user cleared it) counts as a real change
// to NULL instead of being mistaken for "not sent".
function parseReflectionInput(body) {
  const { rating, note } = body ?? {};
  const hasRating = rating !== undefined;
  const hasNote   = note !== undefined;

  if (!hasRating && !hasNote) return { error: "NOTHING_TO_SAVE" };
  if (hasRating && !VALID_REFLECTION_RATINGS.has(rating)) return { error: "INVALID_RATING" };

  let cleanNote = null;
  if (hasNote && note !== null) {
    if (typeof note !== "string") return { error: "INVALID_NOTE" };
    cleanNote = note.trim();
    if (cleanNote.length > MAX_REFLECTION_NOTE_LENGTH) return { error: "NOTE_TOO_LONG" };
    if (cleanNote === "") cleanNote = null;
  }

  return { hasRating, rating: hasRating ? rating : null, hasNote, note: cleanNote };
}

function escapeHtml(raw) {
  return String(raw)
    .replace(/&/g,  "&amp;")
    .replace(/</g,  "&lt;")
    .replace(/>/g,  "&gt;")
    .replace(/"/g,  "&quot;")
    .replace(/'/g,  "&#39;");
}

module.exports = {
  isReservedUsername, isValidUsernameFormat, isValidEmailFormat,
  VALID_DURATIONS, VALID_SKILLS, parseReflectionInput, escapeHtml,
};
