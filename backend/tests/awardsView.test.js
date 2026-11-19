const {
  splitAwards, pickNextUp, groupByCategory, remainingText, progressFraction, stripFinalPeriod,
} = require("../../zenith-mobile/src/utils/awardsView.js");

function award(key, overrides = {}) {
  return { key, title: key, description: `${key}.`, category: "Sessions", threshold: 10, progress: 0, unlocked_at: null, ...overrides };
}

describe("progressFraction", () => {
  it("is progress over threshold, capped at 1", () => {
    expect(progressFraction(award("a", { progress: 5, threshold: 10 }))).toBe(0.5);
    expect(progressFraction(award("a", { progress: 12, threshold: 10 }))).toBe(1);
  });

  it("is 0 when there is no target or no progress", () => {
    expect(progressFraction(award("a", { threshold: 0 }))).toBe(0);
    expect(progressFraction(award("a", { progress: undefined }))).toBe(0);
  });
});

describe("remainingText", () => {
  it("says what is being counted, in the singular when one is left", () => {
    expect(remainingText(award("a", { category: "Sessions", progress: 8 }))).toBe("2 sessions to go");
    expect(remainingText(award("a", { category: "Sessions", progress: 9 }))).toBe("1 session to go");
    expect(remainingText(award("a", { category: "Streaks", threshold: 7, progress: 3 }))).toBe("4 days to go");
    expect(remainingText(award("a", { category: "Skills", threshold: 25, progress: 7 }))).toBe("18 levels to go");
  });

  it("turns focus minutes into hours", () => {
    const focus = threshold => award("a", { category: "Focus", threshold, progress: 201 });

    expect(remainingText(focus(600))).toBe("6h 39m to go");
    expect(remainingText(focus(261))).toBe("1h to go");
    expect(remainingText(focus(230))).toBe("29m to go");
  });

  it("falls back to a plain count for a category it doesn't know", () => {
    expect(remainingText(award("a", { category: "Leaderboard", threshold: 10, progress: 1 }))).toBe("9 to go");
  });

  it("never goes below zero", () => {
    expect(remainingText(award("a", { progress: 15 }))).toBe("0 sessions to go");
  });
});

describe("pickNextUp", () => {
  it("picks the closest locked awards first", () => {
    const awards = [
      award("far",   { progress: 1,  threshold: 10 }),
      award("close", { progress: 8,  threshold: 10 }),
      award("mid",   { progress: 5,  threshold: 10 }),
    ];

    expect(pickNextUp(awards).map(award => award.key)).toEqual(["close", "mid", "far"]);
  });

  it("breaks a tie by how little is left", () => {
    const awards = [
      award("big",   { progress: 50, threshold: 100 }),
      award("small", { progress: 5,  threshold: 10 }),
    ];

    expect(pickNextUp(awards).map(award => award.key)).toEqual(["small", "big"]);
  });

  it("skips earned awards, ones not started, and one-offs", () => {
    const awards = [
      award("earned",  { progress: 10, unlocked_at: "2026-09-01T00:00:00Z" }),
      award("notyet",  { progress: 0 }),
      award("oneoff",  { threshold: 1, progress: 0 }),
      award("started", { progress: 3 }),
    ];

    expect(pickNextUp(awards).map(award => award.key)).toEqual(["started"]);
  });

  it("never offers a streak award, because the streak resets", () => {
    const awards = [
      award("streak", { category: "Streaks", threshold: 7, progress: 6 }),
      award("sessions", { progress: 1 }),
    ];

    expect(pickNextUp(awards).map(award => award.key)).toEqual(["sessions"]);
  });

  it("returns at most the limit", () => {
    const awards = ["a", "b", "c", "d", "e"].map((key, index) => award(key, { progress: index + 1 }));

    expect(pickNextUp(awards)).toHaveLength(3);
    expect(pickNextUp(awards, 2)).toHaveLength(2);
  });

  it("returns nothing when nothing is in progress", () => {
    expect(pickNextUp([award("a"), award("b")])).toEqual([]);
  });
});

describe("splitAwards", () => {
  const awards = [
    award("old",    { unlocked_at: "2026-09-01T00:00:00Z" }),
    award("new",    { unlocked_at: "2026-09-20T00:00:00Z" }),
    award("next",   { progress: 9 }),
    award("halfway", { progress: 5 }),
    award("started", { progress: 2 }),
    award("almost2", { progress: 8 }),
    award("blank"),
  ];

  it("lists earned awards newest first", () => {
    expect(splitAwards(awards).earned.map(award => award.key)).toEqual(["new", "old"]);
  });

  it("features the closest award and lists the next two as also close", () => {
    const { hero, alsoClose, lockedRest } = splitAwards(awards);

    expect(hero.key).toBe("next");
    expect(alsoClose.map(award => award.key)).toEqual(["almost2", "halfway"]);
    expect(lockedRest.map(award => award.key)).toEqual(["started", "blank"]);
  });

  it("puts every award in exactly one place", () => {
    const { earned, hero, alsoClose, lockedRest } = splitAwards(awards);

    expect(earned.length + 1 + alsoClose.length + lockedRest.length).toBe(awards.length);
    expect(hero).toBeTruthy();
  });

  it("points a brand new player at the smallest first step", () => {
    const result = splitAwards([
      award("big", { threshold: 500 }),
      award("first", { threshold: 1 }),
      award("mid", { threshold: 50 }),
    ]);

    expect(result.hero.key).toBe("first");
    expect(result.alsoClose).toEqual([]);
    expect(result.lockedRest.map(award => award.key)).toEqual(["big", "mid"]);
  });

  it("has no hero when nothing is close and something is already earned", () => {
    const result = splitAwards([
      award("done", { unlocked_at: "2026-09-01T00:00:00Z" }),
      award("untouched"),
    ]);

    expect(result.hero).toBeNull();
    expect(result.lockedRest.map(award => award.key)).toEqual(["untouched"]);
  });

  it("copes with everything earned", () => {
    const result = splitAwards([award("a", { unlocked_at: "2026-09-01T00:00:00Z" })]);

    expect(result.lockedRest).toEqual([]);
    expect(result.hero).toBeNull();
    expect(result.alsoClose).toEqual([]);
  });
});

describe("groupByCategory", () => {
  it("groups in the order each category first appears", () => {
    const groups = groupByCategory([
      award("a", { category: "Streaks" }),
      award("b", { category: "Sessions" }),
      award("c", { category: "Streaks" }),
    ]);

    expect(groups.map(group => group.category)).toEqual(["Streaks", "Sessions"]);
    expect(groups[0].items.map(item => item.key)).toEqual(["a", "c"]);
  });

  it("puts an award with no category under Other", () => {
    expect(groupByCategory([award("a", { category: undefined })])[0].category).toBe("Other");
  });
});

describe("stripFinalPeriod", () => {
  it("removes one trailing full stop and nothing else", () => {
    expect(stripFinalPeriod("Completed your first session.")).toBe("Completed your first session");
    expect(stripFinalPeriod("Ends with ellipsis...")).toBe("Ends with ellipsis..");
    expect(stripFinalPeriod("No full stop")).toBe("No full stop");
    expect(stripFinalPeriod(undefined)).toBe("");
  });
});
