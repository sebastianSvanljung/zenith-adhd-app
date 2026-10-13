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
      title: "Focus with a friend", subtitle: "Schedule sessions, climb the leaderboard",
      target: "Friends", dot: false, dismissible: true,
    };
  }

  // 3. Has friends. A rank only shows in the top half, and only once there is some
  // activity behind it; everyone else gets a neutral line, never "last place".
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

module.exports = { describeSocialCard, standingFrom };
