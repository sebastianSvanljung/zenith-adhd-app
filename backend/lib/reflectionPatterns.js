// Turns a user's rated sessions into the few patterns Insights can honestly show.
//
// Ratings are personal and the samples are tiny, so this is deliberately cautious:
// nothing shows until there are enough ratings, a bucket has to be big enough to
// mean something, and it has to stand clearly apart from everything else before a
// pattern is claimed. All the thresholds live here as constants — they are educated
// guesses until real ratings exist, and tuning one should mean changing one line.
//
// Only ratings and session facts go in. The note a user can attach to a session is
// personal text and is never read here.

const MIN_RATED_SESSIONS  = 10;   // rated sessions overall before anything shows
const MIN_BUCKET_SESSIONS = 5;    // sessions a bucket needs before it can be compared
const MIN_REST_SESSIONS   = 3;    // sessions outside the bucket to compare it against
const MIN_LIFT            = 0.20; // how far above the rest its Locked-in rate must be

const LOCKED_IN = 1; // the rating value for "Locked in"

// Rates are compared as fractions, so this only absorbs floating-point noise
// (0.6 - 0.4 is 0.19999999999999996, which is exactly 20 points).
const FLOAT_TOLERANCE = 1e-9;

// Hours are in the user's own timezone and are when the session STARTED.
function timeOfDayLabel(hour) {
  if (!Number.isInteger(hour)) return null;
  if (hour >= 5  && hour < 11) return "Mornings";
  if (hour >= 11 && hour < 17) return "Afternoons";
  if (hour >= 17 && hour < 22) return "Evenings";
  return "Late nights";
}

// Planned length (the choices are 5, 15, 30, 60, 90 and 120 minutes).
function durationLabel(minutes) {
  if (!Number.isFinite(minutes)) return null;
  if (minutes <= 15) return "Short (5-15 min)";
  if (minutes < 60)  return "30 min";
  return "Long (60+ min)";
}

// Groups rows by a label and counts how many were rated Locked in. A row with no
// label for this dimension (no skill, no start time) is left out of its buckets.
function tally(rows, labelOf) {
  const buckets = new Map();
  for (const row of rows) {
    const label = labelOf(row);
    if (!label) continue;
    const bucket = buckets.get(label) ?? { label, n: 0, lockedIn: 0 };
    bucket.n += 1;
    if (row.rating === LOCKED_IN) bucket.lockedIn += 1;
    buckets.set(label, bucket);
  }
  return [...buckets.values()];
}

// The one bucket in this dimension that clearly stands apart from the rest — or null.
// Only buckets ABOVE the rest can win, so nobody is ever shown "you are most
// Distracted at ...". A dimension with fewer than two comparable buckets has
// nothing to compare against, so it never claims anything.
function findPattern(dimension, buckets, total, totalLockedIn) {
  const comparable = buckets.filter(bucket => bucket.n >= MIN_BUCKET_SESSIONS);
  if (comparable.length < 2) return null;

  const winners = [];
  for (const bucket of comparable) {
    const restCount = total - bucket.n;
    if (restCount < MIN_REST_SESSIONS) continue;

    const restLockedIn = totalLockedIn - bucket.lockedIn;
    const lift = bucket.lockedIn / bucket.n - restLockedIn / restCount;
    if (lift < MIN_LIFT - FLOAT_TOLERANCE) continue;

    winners.push({
      dimension,
      label:          bucket.label,
      n:              bucket.n,
      locked_in:      bucket.lockedIn,
      rest_n:         restCount,
      rest_locked_in: restLockedIn,
      lift,
    });
  }

  // Biggest gap first, then the larger sample, then alphabetical so ties never flip between requests.
  winners.sort((first, second) =>
    second.lift - first.lift || second.n - first.n || first.label.localeCompare(second.label));

  if (winners.length === 0) return null;
  const { lift, ...pattern } = winners[0];
  return pattern;
}

// Every bucket with its raw tally, biggest sample first. Sorted by how much data
// there is, not by how good it looks, so it never ranks someone's worst hour at them.
function toTallies(buckets) {
  return [...buckets]
    .sort((first, second) => second.n - first.n || first.label.localeCompare(second.label))
    .map(bucket => ({ label: bucket.label, n: bucket.n, locked_in: bucket.lockedIn }));
}

// rows: [{ rating, startHour, skillName, durationMinutes }] — the user's rated sessions.
// PRO gets the headline patterns; ELITE also gets the raw tallies behind them (`full`).
function buildPatterns(rows, { isElite }) {
  const total         = rows.length;
  const totalLockedIn = rows.filter(row => row.rating === LOCKED_IN).length;

  const result = {
    rated_sessions: total,
    min_needed:     MIN_RATED_SESSIONS,
    min_bucket:     MIN_BUCKET_SESSIONS,
    ready:          total >= MIN_RATED_SESSIONS,
    overall:        { locked_in: totalLockedIn, total },
    headline:       [],
    full:           null,
  };
  if (!result.ready) return result;

  const timeBuckets     = tally(rows, row => timeOfDayLabel(row.startHour));
  const skillBuckets    = tally(rows, row => row.skillName);
  const durationBuckets = tally(rows, row => durationLabel(row.durationMinutes));

  result.headline = [
    findPattern("time_of_day", timeBuckets,  total, totalLockedIn),
    findPattern("skill",       skillBuckets, total, totalLockedIn),
  ].filter(Boolean);

  if (isElite) {
    result.full = {
      time_of_day: toTallies(timeBuckets),
      skill:       toTallies(skillBuckets),
      duration:    toTallies(durationBuckets),
    };
  }

  return result;
}

module.exports = {
  buildPatterns,
  MIN_RATED_SESSIONS, MIN_BUCKET_SESSIONS, MIN_REST_SESSIONS, MIN_LIFT,
};
