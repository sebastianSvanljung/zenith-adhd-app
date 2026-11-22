// How a burst of sparks spreads. `arcDegrees` is how wide the spread is, `centerDegrees`
// where it points (0 is straight up, clockwise), `gravity` how far, in points, the
// sparks drift down (negative: up) by the end, and `shape` what each spark looks like.
const PATTERNS = {
  radial: { arcDegrees: 360, centerDegrees: 0,  gravity: 0,   shape: "dot" },
  streak: { arcDegrees: 360, centerDegrees: 0,  gravity: 0,   shape: "streak" },
  shard:  { arcDegrees: 360, centerDegrees: 0,  gravity: 0,   shape: "shard" },
  fall:   { arcDegrees: 360, centerDegrees: 0,  gravity: 28,  shape: "dot" },
  fan:    { arcDegrees: 180, centerDegrees: 0,  gravity: 0,   shape: "dot" },
  drift:  { arcDegrees: 60,  centerDegrees: 90, gravity: 0,   shape: "dot" },
  rise:   { arcDegrees: 140, centerDegrees: 0,  gravity: -40, shape: "dot" },
};

export function sparkPattern(name) {
  return PATTERNS[name] ?? PATTERNS.radial;
}

/**
 * The direction of each spark in a burst, in degrees clockwise from straight up.
 * A full circle is spread evenly; a narrower arc is spread across its width.
 *
 * @param {string} patternName
 * @param {number} count
 * @param {number} [offsetDegrees]
 * @returns {number[]}
 */
export function sparkAngles(patternName, count, offsetDegrees = 0) {
  const { arcDegrees, centerDegrees } = sparkPattern(patternName);

  if (arcDegrees >= 360) {
    return Array.from({ length: count }, (_, index) => offsetDegrees + (index * 360) / count);
  }

  if (count === 1) return [centerDegrees + offsetDegrees];

  const start = centerDegrees - arcDegrees / 2;
  return Array.from({ length: count }, (_, index) => offsetDegrees + start + (index * arcDegrees) / (count - 1));
}
