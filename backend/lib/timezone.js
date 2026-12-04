const TIMEZONE_CHANGE_COOLDOWN_HOURS = 24;

function canonicalTimezone(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > 64)
    return null;
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: value,
    }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

module.exports = { canonicalTimezone, TIMEZONE_CHANGE_COOLDOWN_HOURS };
