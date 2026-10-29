const { describeSocialCard, standingFrom, describeLeaderboardStanding, LEADERBOARD_ENABLED } = require("../../zenith-mobile/src/utils/socialCard.js");

function summary(overrides = {}) {
  return {
    loaded: true, friendCount: 0, incomingRequests: 0, pendingInvites: 0,
    rank: null, total: 0, activeDays: null,
    ...overrides,
  };
}

function card(summaryOverrides, dismissed = false) {
  return describeSocialCard({ summary: summary(summaryOverrides), dismissed });
}

describe("describeSocialCard — what shows first", () => {
  it("shows nothing until the numbers have loaded", () => {
    expect(card({ loaded: false, incomingRequests: 3 })).toBeNull();
  });

  it("puts a waiting friend request first, with a dot, and opens Friends", () => {
    const shown = card({ incomingRequests: 2, friendCount: 4, rank: 1, total: 5, activeDays: 6 });

    expect(shown).toMatchObject({ kind: "waiting", title: "2 friend requests", target: "Friends", dot: true, dismissible: false });
  });

  it("says a single request in the singular", () => {
    expect(card({ incomingRequests: 1 }).title).toBe("1 friend request");
  });

  it("opens Focus Together for a session invite", () => {
    expect(card({ pendingInvites: 2 })).toMatchObject({ title: "2 session invites", target: "FocusTogether", dot: true });
    expect(card({ pendingInvites: 1 }).title).toBe("1 session invite");
  });

  it("combines requests and invites into one line and opens Friends", () => {
    expect(card({ incomingRequests: 1, pendingInvites: 2 })).toMatchObject({ title: "3 waiting for you", target: "Friends" });
  });

  it("never shows a dot on the ordinary states", () => {
    expect(card({}).dot).toBe(false);
    expect(describeLeaderboardStanding({ rank: 1, total: 4, activeDays: 2 }).dot).toBe(false);
  });
});

describe("describeSocialCard — no friends yet", () => {
  it("offers a way in that goes straight to Friends and can be dismissed", () => {
    expect(card({})).toMatchObject({ kind: "invite", title: "Focus with a friend", target: "Friends", dismissible: true });
  });

  it("stays hidden once dismissed", () => {
    expect(card({}, true)).toBeNull();
  });

  it("still shows something a person is waiting on after the suggestion was dismissed", () => {
    expect(card({ incomingRequests: 1 }, true)).not.toBeNull();
  });

  it("stops offering it as soon as there is a friend, dismissed or not", () => {
    expect(card({ friendCount: 1, rank: 1, total: 2, activeDays: 1 }, false)?.kind).not.toBe("invite");
  });
});

// The leaderboard itself is disabled right now (too few real users for a
// rank to mean anything) — describeSocialCard must show nothing at all for
// what would otherwise be a rank/leaderboard card, rather than pointing
// someone at a screen that's been pulled from the menu.
describe("describeSocialCard — leaderboard disabled", () => {
  it("is actually disabled", () => {
    expect(LEADERBOARD_ENABLED).toBe(false);
  });

  it("shows nothing once there's a friend, instead of a rank or leaderboard card", () => {
    expect(card({ friendCount: 1, rank: 1, total: 2, activeDays: 1 })).toBeNull();
    expect(card({ friendCount: 2, rank: null, total: 0, activeDays: null })).toBeNull();
  });

  it("does not dangle the leaderboard in the no-friends-yet copy", () => {
    expect(card({}).subtitle).not.toMatch(/leaderboard/i);
  });
});

// This is the leaderboard's own display logic — kept fully tested on its own
// even while LEADERBOARD_ENABLED is false, since it's correct and finished,
// not dead code, and needs to still be right the moment the flag flips back.
describe("describeLeaderboardStanding", () => {
  const withFriends = (rank, total, activeDays) => describeLeaderboardStanding({ rank, total, activeDays });

  it("shows the rank in the top half", () => {
    expect(withFriends(2, 4, 3)).toMatchObject({ kind: "rank", rankText: "#2", subtitle: "of 4 · 3 days active", target: "Leaderboard" });
  });

  it("says one active day in the singular", () => {
    expect(withFriends(1, 3, 1).subtitle).toBe("of 3 · 1 day active");
  });

  it("never shows a rank in the bottom half, only a neutral line", () => {
    const shown = withFriends(3, 4, 2);

    expect(shown.rankText).toBeNull();
    expect(shown).toMatchObject({ kind: "leaderboard", title: "Leaderboard", subtitle: "2 days active this week" });
  });

  it("never shows last place", () => {
    expect(withFriends(4, 4, 1).rankText).toBeNull();
  });

  it("counts the top half as the higher half of an odd group", () => {
    expect(withFriends(2, 3, 2).rankText).toBe("#2");
    expect(withFriends(3, 3, 2).rankText).toBeNull();
  });

  it("does not show a rank with no activity, even in first place", () => {
    const shown = withFriends(1, 3, 0);

    expect(shown.rankText).toBeNull();
    expect(shown.subtitle).toBe("Nothing yet this week");
  });

  it("falls back to a neutral line if the standing could not be loaded", () => {
    const shown = describeLeaderboardStanding({ rank: null, total: 0, activeDays: null });

    expect(shown).toMatchObject({ kind: "leaderboard", rankText: null, subtitle: "See how your week is going" });
  });
});

describe("standingFrom", () => {
  it("ranks by how many people were strictly more active", () => {
    const rows = [
      { is_self: false, active_days: 5 },
      { is_self: true,  active_days: 3 },
      { is_self: false, active_days: 1 },
    ];

    expect(standingFrom(rows)).toEqual({ rank: 2, total: 3, activeDays: 3 });
  });

  it("gives tied people the same rank", () => {
    const rows = [
      { is_self: false, active_days: 4 },
      { is_self: true,  active_days: 4 },
      { is_self: false, active_days: 2 },
    ];

    expect(standingFrom(rows).rank).toBe(1);
  });

  it("returns null when the person is not in the list", () => {
    expect(standingFrom([{ is_self: false, active_days: 2 }])).toBeNull();
    expect(standingFrom([])).toBeNull();
  });
});
