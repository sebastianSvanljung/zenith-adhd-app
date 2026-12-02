const { track: trackEvent } = require("../analytics.js");

// The app's own sync and RevenueCat's webhook both write a person's plan, and either can
// arrive first or arrive twice. Reporting only when the stored plan really differs counts
// each change once, whichever of them made it.
function trackPlanChange(externalId, roleBefore, roleAfter) {
  if (!roleBefore || roleBefore === roleAfter) return;

  let cause = "switched";
  if (roleAfter === "FREE") cause = "ended";
  else if (roleBefore === "FREE") cause = "subscribed";

  trackEvent(externalId, "plan_changed", { to: roleAfter, cause });
}

module.exports = { trackPlanChange };
