// What the Dashboard's social card should say, worked out from plain numbers.
//
// A function of its inputs with no React or app imports, on purpose: every state can
// be tested with made-up numbers. It is CommonJS for the same reason as
// utils/scheduledSession.js: the backend's Jest setup is the only test runner in the
// repo, and it can load this file as it is (see backend/tests/socialCard.test.js).
//
// The card is a way in to the social side of the app, never a nag and never a scoreboard
// that makes anyone feel bad. Someone's own request or invite always comes first, the
// "add a friend" nudge can be dismissed for good, and a rank is only ever shown when it
// is in the top half.

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// Hidden for now, not removed — see MoreScreen.js and backend/cron/index.js
// for the matching Leaderboard menu row and reward cron, both paused for the
// same reason: the real user count is too small for a leaderboard to mean
// anything yet. A friend request or a session invite someone already sent is
// a real thing regardless of user count, so those branches below are untouched
// — only the two branches that point at the leaderboard itself are gated.
const LEADERBOARD_ENABLED = false;

// Where someone stands on the weekly leaderboard, from the rows the server returns
// ({ is_self, active_days }). Ties share a rank: it is one plus the number of people who
// were strictly more active. Null when the person isn't in the list.
function standingFrom(rows) {
  const self = rows.find(row => row.is_self);
  if (!self) return null;

  const moreActive = rows.filter(row => row.active_days > self.active_days).length;
  return { rank: moreActive + 1, total: rows.length, activeDays: self.active_days };
}

function waitingCard(title, target) {
  return {
    kind: "waiting", icon: "person-add-outline", rankText: null,
    title, subtitle: "Tap to answer", target, dot: true, dismissible: false,
  };
}

// summary: { loaded, friendCount, incomingRequests, pendingInvites, rank, total, activeDays }
// (rank, total and activeDays are null when they couldn't be loaded, or there are no friends)
// Returns null when there is nothing worth showing.
function describeSocialCard({ summary, dismissed }) {
  const { loaded, friendCount, incomingRequests, pendingInvites, rank, total, activeDays } = summary;
  if (!loaded) return null;

  // 1. Something a real person is waiting on comes first.
  if (incomingRequests > 0 && pendingInvites > 0) {
    return waitingCard(`${incomingRequests + pendingInvites} waiting for you`, "Friends");
  }
  if (incomingRequests > 0) return waitingCard(plural(incomingRequests, "friend request"), "Friends");
  if (pendingInvites > 0)   return waitingCard(plural(pendingInvites, "session invite"), "FocusTogether");

  // 2. No friends yet: one gentle way in, which the person can turn off for good.
  if (friendCount === 0) {
    if (dismissed) return null;
    return {
      kind: "invite", icon: "people-outline", rankText: null,
      title: "Focus with a friend", subtitle: "Schedule sessions, focus side by side",
      target: "Friends", dot: false, dismissible: true,
    };
  }

  if (!LEADERBOARD_ENABLED) return null;

  // 3. Has friends — what the leaderboard itself would show.
  return describeLeaderboardStanding({ rank, total, activeDays });
}

// Split out from describeSocialCard so this logic keeps full test coverage
// while LEADERBOARD_ENABLED is false — it's correct, finished logic that's
// ready to come straight back the moment the flag flips, not dead code.
// A rank only shows in the top half, and only once there is some activity
// behind it; everyone else gets a neutral line, never "last place".
function describeLeaderboardStanding({ rank, total, activeDays }) {
  const inTopHalf = rank !== null && activeDays >= 1 && rank <= Math.ceil(total / 2);
  if (inTopHalf) {
    return {
      kind: "rank", icon: "podium-outline", rankText: `#${rank}`,
      title: "On the leaderboard!", subtitle: `of ${total} · ${plural(activeDays, "day")} active`,
      target: "Leaderboard", dot: false, dismissible: false,
    };
  }

  let subtitle = "See how your week is going";
  if (activeDays === 0) subtitle = "Nothing yet this week";
  else if (activeDays > 0) subtitle = `${plural(activeDays, "day")} active this week`;

  return {
    kind: "leaderboard", icon: "podium-outline", rankText: null,
    title: "Leaderboard", subtitle,
    target: "Leaderboard", dot: false, dismissible: false,
  };
}

module.exports = { describeSocialCard, standingFrom, describeLeaderboardStanding, LEADERBOARD_ENABLED };
