import { PLAN_LIMITS } from "../constants/plans";

// The words on the card shown when a plan is bought or restored. Only things the app really
// does are listed: nothing hidden, and nothing the server does not enforce.

const { pauseMinutes, templates, historyDays, insightsDays } = PLAN_LIMITS;

const PRO_ROWS = [
  { glyph: "history",   name: `${historyDays.PRO} days of history`,            detail: `up from ${historyDays.FREE} days` },
  { glyph: "export",    name: "Export sessions as CSV",                  detail: "new, from History" },
  { glyph: "pause",     name: `${pauseMinutes.PRO} min of pause per session`, detail: `up from ${pauseMinutes.FREE}` },
  { glyph: "templates", name: `${templates.PRO} saved task templates`,   detail: `up from ${templates.FREE}` },
  { glyph: "insights",  name: `Insights, last ${insightsDays.PRO} days`,         detail: "start time, top skill, patterns" },
];

const ELITE_ROWS = [
  { glyph: "history",   name: "1 year of history",                        detail: "and CSV export" },
  { glyph: "pause",     name: `${pauseMinutes.ELITE} min of pause per session`, detail: `up from ${pauseMinutes.FREE}` },
  { glyph: "templates", name: "Unlimited task templates",                 detail: `up from ${templates.FREE}` },
  { glyph: "insights",  name: `Insights, last ${insightsDays.ELITE} days`,        detail: "ranked skills, trend, tallies" },
  { glyph: "shield",    name: "Instant Streak Shield refill",             detail: "a used shield comes straight back" },
];

export const PLAN_ROWS = { PRO: PRO_ROWS, ELITE: ELITE_ROWS };

// From PRO, only what changes is listed, so CSV export is not.
const UPGRADE_DETAILS = {
  history:   `was ${historyDays.PRO} days`,
  pause:     `was ${pauseMinutes.PRO}`,
  templates: `was ${templates.PRO}`,
  insights:  `was ${insightsDays.PRO} days, adds ranks and tallies`,
  shield:    "new with ELITE",
};

const BILLING_NEW     = "Renews monthly. Manage it in your Apple ID settings";
const BILLING_UPGRADE = "Manage it any time in your Apple ID settings";

// How long a restored plan lasts, in the phone's own date. Empty if Apple gave no end date.
function restoredPeriodLine(role, endsAt, renews) {
  const end = endsAt ? new Date(endsAt) : null;
  if (!end || Number.isNaN(end.getTime())) return "";

  const date = end.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return renews
    ? `You have ${role} until ${date}. It then renews unless you cancel in your Apple ID settings`
    : `You have ${role} until ${date}. It will not renew`;
}

/**
 * @param {{ role: "PRO" | "ELITE", fromRole?: string, source?: "purchase" | "restore", sessionRunning?: boolean, endsAt?: string | null, renews?: boolean }} moment
 */
export function planCardContent({ role, fromRole = "FREE", source = "purchase", sessionRunning = false, endsAt = null, renews = false }) {
  const isRestore = source === "restore";
  const isUpgrade = !isRestore && fromRole === "PRO" && role === "ELITE";
  const planRows  = role === "ELITE" ? ELITE_ROWS : PRO_ROWS;

  let title = `You're on ${role}`;
  if (isUpgrade) title = "Upgraded to ELITE";
  if (isRestore) title = `${role} is on`;

  let rows = planRows.map(row => ({ ...row }));
  if (isUpgrade) rows = rows.map(row => ({ ...row, detail: UPGRADE_DETAILS[row.glyph] }));
  if (isRestore) rows = rows.map(row => ({ ...row, detail: "" }));

  const startsSession = !isRestore && !sessionRunning;

  return {
    role,
    title,
    sub:     isRestore ? "Restored from your Apple ID" : "",
    rows,
    billing: isRestore ? restoredPeriodLine(role, endsAt, renews) : isUpgrade ? BILLING_UPGRADE : BILLING_NEW,
    primary: startsSession ? { label: "Start a session", action: "start" } : { label: "Done", action: "close" },
    quiet:   startsSession ? { label: "Close", action: "close" } : null,
    still:   isRestore,
  };
}
