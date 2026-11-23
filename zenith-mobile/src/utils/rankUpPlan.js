import { getRankStart } from "./ranks";
import { rankUpCopy } from "./rankUpCopy";
import { rankLookFor } from "../constants/rankLook";
import { RANK_MOTION, STEP_BANDS, STEP_RING } from "../constants/rankMotion";

// The charge ring starts this long after the card, so the card has arrived first.
const CHARGE_STARTS_AT_MS = 160;
const GOLD_SPARKS_FROM_LEVEL = 90;

/**
 * Everything the rank-up card needs to play one level-up: the words, the look,
 * and the timings. `previousLevel` is where the session started, so a jump over
 * a rank boundary (4 to 6) plays the new-rank moment, once, for the highest rank
 * reached.
 *
 * @param {number} level
 * @param {number} [previousLevel]
 */
export function rankUpPlanFor(level, previousLevel = level - 1) {
  const copy      = rankUpCopy(level, previousLevel);
  const look      = rankLookFor(level);
  const rankStart = getRankStart(level);
  const motion    = RANK_MOTION[rankStart];
  const goldSparks = rankStart >= GOLD_SPARKS_FROM_LEVEL;

  if (copy.isNewRank && motion.newRank) {
    const row = motion.newRank;
    return {
      copy, look, kind: rankStart === 100 ? "tamiro" : "newRank", rankStart, goldSparks,
      chargeMs: row.chargeMs,
      snapAtMs: CHARGE_STARTS_AT_MS + row.chargeMs,
      pop:      row.pop,
      arrival:  row.arrival ?? null,
      rings:    row.rings,
      sparks:   row.sparks,
      bloom:    row.bloom,
      haptics:  row.haptics,
    };
  }

  const band = STEP_BANDS[motion.band];
  return {
    copy, look, kind: "step", rankStart, goldSparks,
    chargeMs: band.chargeMs,
    snapAtMs: CHARGE_STARTS_AT_MS + band.chargeMs,
    pop:      motion.stepPop ?? band.pop,
    arrival:  null,
    rings:    [{ scale: band.ringScale, at: 0, durationMs: STEP_RING.durationMs }],
    sparks:   [{ count: band.sparks.count, distance: band.sparks.distance, pattern: motion.stepSparks, at: 0 }],
    bloom:    band.bloom,
    haptics:  band.haptics,
  };
}
