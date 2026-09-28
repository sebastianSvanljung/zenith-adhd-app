const {
  buildPatterns, MIN_RATED_SESSIONS, MIN_BUCKET_SESSIONS, MIN_REST_SESSIONS, MIN_LIFT,
} = require("../lib/reflectionPatterns.js");

const LOCKED_IN = 1;
const OKAY = 2;
const DISTRACTED = 3;

// A run of identical rated sessions: `count` sessions started at `hour`.
function sessions(count, { hour = 14, rating = OKAY, skillName = "Logic Flow", durationMinutes = 30 } = {}) {
  return Array.from({ length: count }, () => ({ rating, startHour: hour, skillName, durationMinutes }));
}

const MORNING = 8;
const AFTERNOON = 14;
const EVENING = 19;

describe("buildPatterns — when anything shows at all", () => {
  it("reports how far along the user is and shows nothing below the minimum", () => {
    const result = buildPatterns(sessions(MIN_RATED_SESSIONS - 1, { rating: LOCKED_IN }), { isElite: true });

    expect(result.rated_sessions).toBe(MIN_RATED_SESSIONS - 1);
    expect(result.min_needed).toBe(MIN_RATED_SESSIONS);
    expect(result.min_bucket).toBe(MIN_BUCKET_SESSIONS);
    expect(result.ready).toBe(false);
    expect(result.headline).toEqual([]);
    expect(result.full).toBeNull();
  });

  it("is ready at exactly the minimum", () => {
    const result = buildPatterns(sessions(MIN_RATED_SESSIONS), { isElite: false });

    expect(result.ready).toBe(true);
  });

  it("counts Locked in sessions overall", () => {
    const rows = [...sessions(4, { rating: LOCKED_IN }), ...sessions(3), ...sessions(3, { rating: DISTRACTED })];

    expect(buildPatterns(rows, { isElite: false }).overall).toEqual({ locked_in: 4, total: 10 });
  });
});

describe("buildPatterns — when a pattern is claimed", () => {
  it("needs enough sessions in a bucket, and something else to compare it with", () => {
    // Four mornings is one short, so only afternoons is comparable — nothing to compare.
    const tooFew = [...sessions(MIN_BUCKET_SESSIONS - 1, { hour: MORNING, rating: LOCKED_IN }), ...sessions(6, { hour: AFTERNOON })];
    expect(buildPatterns(tooFew, { isElite: false }).headline).toEqual([]);

    // Five mornings makes two comparable buckets, and mornings stands well apart.
    const enough = [...sessions(MIN_BUCKET_SESSIONS, { hour: MORNING, rating: LOCKED_IN }), ...sessions(5, { hour: AFTERNOON })];
    const [pattern] = buildPatterns(enough, { isElite: false }).headline;
    expect(pattern).toMatchObject({ dimension: "time_of_day", label: "Mornings", n: 5, locked_in: 5, rest_n: 5, rest_locked_in: 0 });
  });

  it("claims a gap of exactly 20 points", () => {
    expect(MIN_LIFT).toBeCloseTo(0.2);
    // Mornings 3 of 5 (60%) against the other ten sessions 4 of 10 (40%).
    const rows = [
      ...sessions(3, { hour: MORNING, rating: LOCKED_IN }),   ...sessions(2, { hour: MORNING }),
      ...sessions(2, { hour: AFTERNOON, rating: LOCKED_IN }), ...sessions(3, { hour: AFTERNOON }),
      ...sessions(2, { hour: EVENING, rating: LOCKED_IN }),   ...sessions(3, { hour: EVENING }),
    ];

    const { headline } = buildPatterns(rows, { isElite: false });

    expect(headline.map(pattern => pattern.label)).toEqual(["Mornings"]);
  });

  it("does not round a 19 point gap up to 20", () => {
    // Mornings 12 of 20 (60%) against the other 100 sessions 41 of 100 (41%): 19 points.
    const rows = [
      ...sessions(12, { hour: MORNING, rating: LOCKED_IN }),   ...sessions(8, { hour: MORNING }),
      ...sessions(41, { hour: AFTERNOON, rating: LOCKED_IN }), ...sessions(59, { hour: AFTERNOON }),
    ];

    expect(buildPatterns(rows, { isElite: false }).headline).toEqual([]);
  });

  it("claims a gap of exactly 20 points even when floating point makes it 19.999...", () => {
    // Mornings 12 of 20 (60%) against the other 100 sessions 40 of 100 (40%).
    const rows = [
      ...sessions(12, { hour: MORNING, rating: LOCKED_IN }),   ...sessions(8, { hour: MORNING }),
      ...sessions(40, { hour: AFTERNOON, rating: LOCKED_IN }), ...sessions(60, { hour: AFTERNOON }),
    ];

    expect(buildPatterns(rows, { isElite: false }).headline.map(pattern => pattern.label)).toEqual(["Mornings"]);
  });

  it("claims nothing when the gap is below 20 points", () => {
    // Mornings 3 of 5 (60%) against the other ten 5 of 10 (50%).
    const rows = [
      ...sessions(3, { hour: MORNING, rating: LOCKED_IN }),   ...sessions(2, { hour: MORNING }),
      ...sessions(2, { hour: AFTERNOON, rating: LOCKED_IN }), ...sessions(3, { hour: AFTERNOON }),
      ...sessions(3, { hour: EVENING, rating: LOCKED_IN }),   ...sessions(2, { hour: EVENING }),
    ];

    expect(buildPatterns(rows, { isElite: false }).headline).toEqual([]);
  });

  it("claims nothing when every session was Okay", () => {
    const rows = [...sessions(6, { hour: MORNING }), ...sessions(6, { hour: AFTERNOON })];

    const result = buildPatterns(rows, { isElite: false });

    expect(result.ready).toBe(true);
    expect(result.headline).toEqual([]);
  });

  it("only ever claims a bucket that is better than the rest, never a worse one", () => {
    // Mornings are all Distracted and afternoons all Locked in: only afternoons can be named.
    const rows = [...sessions(6, { hour: MORNING, rating: DISTRACTED }), ...sessions(6, { hour: AFTERNOON, rating: LOCKED_IN })];

    const { headline } = buildPatterns(rows, { isElite: false });

    expect(headline.map(pattern => pattern.label)).toEqual(["Afternoons"]);
  });

  it("breaks a tie the same way every time, by label", () => {
    const rows = [
      ...sessions(5, { hour: MORNING, rating: LOCKED_IN }),
      ...sessions(5, { hour: EVENING, rating: LOCKED_IN }),
      ...sessions(5, { hour: AFTERNOON }),
    ];

    expect(buildPatterns(rows, { isElite: false }).headline[0].label).toBe("Evenings");
  });

  it("can name a time of day and a skill together", () => {
    const rows = [
      ...sessions(5, { hour: MORNING,   rating: LOCKED_IN, skillName: "Discipline" }),
      ...sessions(5, { hour: AFTERNOON, rating: OKAY,      skillName: "Logic Flow" }),
    ];

    const dimensions = buildPatterns(rows, { isElite: false }).headline.map(pattern => pattern.dimension);

    expect(dimensions).toEqual(["time_of_day", "skill"]);
  });

  it("ignores sessions with no skill or no start hour when grouping, but still counts them overall", () => {
    const rows = [
      ...sessions(5, { hour: MORNING,   rating: LOCKED_IN }),
      ...sessions(5, { hour: AFTERNOON, rating: OKAY }),
      { rating: OKAY, startHour: null, skillName: null, durationMinutes: 30 },
    ];

    const result = buildPatterns(rows, { isElite: true });

    expect(result.rated_sessions).toBe(11);
    expect(result.full.skill).toEqual([{ label: "Logic Flow", n: 10, locked_in: 5 }]);
    expect(result.full.time_of_day.map(bucket => bucket.n)).toEqual([5, 5]);
  });

  it("uses named minimums rather than magic numbers", () => {
    expect(MIN_BUCKET_SESSIONS).toBe(5);
    expect(MIN_REST_SESSIONS).toBe(3);
  });
});

describe("buildPatterns — what each tier gets", () => {
  const rows = [
    ...sessions(6, { hour: MORNING,   rating: LOCKED_IN, durationMinutes: 15 }),
    ...sessions(5, { hour: AFTERNOON, rating: OKAY,      durationMinutes: 60 }),
    ...sessions(1, { hour: 23,        rating: OKAY,      durationMinutes: 30 }),
  ];

  it("gives PRO the headline and no full breakdown", () => {
    const result = buildPatterns(rows, { isElite: false });

    expect(result.headline.length).toBeGreaterThan(0);
    expect(result.full).toBeNull();
  });

  it("gives ELITE the raw tallies for every dimension, biggest sample first", () => {
    const { full } = buildPatterns(rows, { isElite: true });

    expect(full.time_of_day).toEqual([
      { label: "Mornings",    n: 6, locked_in: 6 },
      { label: "Afternoons",  n: 5, locked_in: 0 },
      { label: "Late nights", n: 1, locked_in: 0 },
    ]);
    expect(full.duration.map(bucket => bucket.label)).toEqual(["Short (5-15 min)", "Long (60+ min)", "30 min"]);
    expect(full.skill).toEqual([{ label: "Logic Flow", n: 12, locked_in: 6 }]);
  });

  it("never reads or returns a session note", () => {
    const withNotes = rows.map(row => ({ ...row, note: "private words" }));

    const result = buildPatterns(withNotes, { isElite: true });

    expect(JSON.stringify(result)).not.toContain("private words");
  });
});
