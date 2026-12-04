const { track: trackEvent } = require("../analytics.js");

function trackPlanChange(externalId, roleBefore, roleAfter) {
  if (!roleBefore || roleBefore === roleAfter) return;

  let cause = "switched";
  if (roleAfter === "FREE") cause = "ended";
  else if (roleBefore === "FREE") cause = "subscribed";

  trackEvent(externalId, "plan_changed", { to: roleAfter, cause });
}

module.exports = { trackPlanChange };
