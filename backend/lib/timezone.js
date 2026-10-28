// The timezone a phone reports is trusted for one thing: which hour of the day a
// session starts in, which decides the Neural Clock window (peak, hyperfocus,
// Red Zone). It comes from the device, so it is checked before it is stored.

// How long a stored timezone stays put once it has been set or changed. A person
// who really travels gets their windows moved a day later; nobody can hop between
// zones from one session to the next to pick the best multiplier.
const TIMEZONE_CHANGE_COOLDOWN_HOURS = 24;

// Returns the canonical name of a real timezone ("europe/helsinki" becomes
// "Europe/Helsinki"), or null for anything that isn't one, including a missing or
// non-string value. Intl is what getLocalHour uses to read the hour, so a name it
// rejects could never have worked there anyway.
function canonicalTimezone(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > 64) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

module.exports = { canonicalTimezone, TIMEZONE_CHANGE_COOLDOWN_HOURS };
