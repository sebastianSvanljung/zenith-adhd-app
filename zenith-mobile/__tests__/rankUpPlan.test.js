import { rankUpPlanFor } from "../src/utils/rankUpPlan";
import { RANK_MOTION } from "../src/constants/rankMotion";
import { RANK_LOOK } from "../src/constants/rankLook";

const RANK_STARTS = [1, 5, 10, 15, 20, 30, 40, 50, 60, 75, 90, 100];
const NEW_RANK_STARTS = RANK_STARTS.filter(level => level > 1);

describe("rank motion table", () => {
  it("has exactly the same ranks as the look table", () => {
    expect(Object.keys(RANK_MOTION).map(Number).sort((first, second) => first - second))
      .toEqual(Object.keys(RANK_LOOK).map(Number).sort((first, second) => first - second));
  });

  it("gives every rank except the first its own new-rank moment", () => {
    expect(RANK_MOTION[1].newRank).toBeNull();
    for (const start of NEW_RANK_STARTS) expect(RANK_MOTION[start].newRank).not.toBeNull();
  });

  it("keeps every haptic tap at least 90 ms from the one before it", () => {
    for (const start of NEW_RANK_STARTS) {
      const times = RANK_MOTION[start].newRank.haptics.map(tap => tap.at).sort((first, second) => first - second);
      for (let index = 1; index < times.length; index++) {
        expect(times[index] - times[index - 1]).toBeGreaterThanOrEqual(90);
      }
    }
  });

  it("keeps ring flights inside the 320 point card", () => {
    for (const start of NEW_RANK_STARTS) {
      const footprint = RANK_LOOK[start].footprint;
      const biggest   = Math.max(...RANK_MOTION[start].newRank.rings.map(ring => ring.scale));
      expect(biggest * footprint * 1.04).toBeLessThan(330);
    }
  });
});

describe("rankUpPlanFor an ordinary step", () => {
  it("is lively but short, with one ring and two taps", () => {
    const plan = rankUpPlanFor(3);

    expect(plan.kind).toBe("step");
    expect(plan.rings).toHaveLength(1);
    expect(plan.haptics).toHaveLength(2);
    expect(plan.snapAtMs).toBe(160 + 420);
    expect(plan.copy.isNewRank).toBe(false);
  });

  it("uses the band of its rank", () => {
    expect(rankUpPlanFor(3).chargeMs).toBe(420);
    expect(rankUpPlanFor(17).chargeMs).toBe(460);
    expect(rankUpPlanFor(45).chargeMs).toBe(500);
    expect(rankUpPlanFor(80).chargeMs).toBe(540);
  });

  it("is still a step past level 100", () => {
    const plan = rankUpPlanFor(101);

    expect(plan.kind).toBe("step");
    expect(plan.copy.eyebrow).toBeNull();
  });
});

describe("rankUpPlanFor a new rank", () => {
  it("is bigger than any step: more rings, more taps and more sparks", () => {
    const strongestStep = rankUpPlanFor(80);
    const weakestRank   = rankUpPlanFor(5, 4);

    expect(weakestRank.kind).toBe("newRank");
    expect(weakestRank.rings.length).toBeGreaterThan(strongestStep.rings.length);
    expect(weakestRank.haptics.length).toBeGreaterThan(strongestStep.haptics.length);
    expect(weakestRank.sparks[0].count).toBeGreaterThan(strongestStep.sparks[0].count);
  });

  it("plays the new-rank moment once for a jump over a boundary", () => {
    const plan = rankUpPlanFor(6, 4);

    expect(plan.kind).toBe("newRank");
    expect(plan.copy.title).toBe("Rank 2");
  });

  it("plays only the highest rank when a jump crosses two", () => {
    expect(rankUpPlanFor(16, 9).copy.title).toBe("Rank 4");
  });

  it("makes Tamiro the grandest: most rings, taps and sparks", () => {
    const tamiro = rankUpPlanFor(100);

    expect(tamiro.kind).toBe("tamiro");
    expect(tamiro.rings).toHaveLength(4);
    expect(tamiro.haptics).toHaveLength(5);
    expect(tamiro.sparks.reduce((total, wave) => total + wave.count, 0)).toBe(14);
    for (const start of NEW_RANK_STARTS.filter(level => level < 100)) {
      expect(tamiro.haptics.length).toBeGreaterThanOrEqual(RANK_MOTION[start].newRank.haptics.length);
    }
  });

  it("uses gold sparks only from level 90", () => {
    expect(rankUpPlanFor(60, 59).goldSparks).toBe(false);
    expect(rankUpPlanFor(90, 89).goldSparks).toBe(true);
    expect(rankUpPlanFor(100, 99).goldSparks).toBe(true);
  });

  it("starts the snap after the charge, for every rank", () => {
    for (const start of NEW_RANK_STARTS) {
      const plan = rankUpPlanFor(start, start - 1);
      expect(plan.snapAtMs).toBe(160 + plan.chargeMs);
    }
  });
});

describe("rank arrivals", () => {
  const ARRIVAL_RANKS = [5, 10, 15, 20, 30];

  it("gives each of the first five new ranks its own arrival", () => {
    const kinds = ARRIVAL_RANKS.map(start => rankUpPlanFor(start, start - 1).arrival.kind);

    expect(kinds).toEqual(["kindle", "click", "weight", "spinup", "cut"]);
  });

  it("never plays an arrival on an ordinary step", () => {
    expect(rankUpPlanFor(7).arrival).toBeNull();
    expect(rankUpPlanFor(101).arrival).toBeNull();
  });

  it("only hides a piece the rank really has, so nothing is drawn twice or missing", () => {
    for (const start of ARRIVAL_RANKS) {
      const { arrival, look } = rankUpPlanFor(start, start - 1);
      if (arrival.hides.innerRing) expect(look.innerRing).toBe(true);
      if (arrival.hides.outerRim) expect(look.outerRim).toBeTruthy();
      if (arrival.hides.halo)     expect(look.halo).toBeTruthy();
      if (arrival.hides.ticks)    expect(look.ticks).toBeGreaterThan(0);
    }
  });

  it("brings in only the ticks the smaller ring did not have, when the ticks double", () => {
    expect(rankUpPlanFor(20, 19).arrival.hides.ticks).toBe("even");
    expect(rankUpPlanFor(10, 9).arrival.hides.ticks).toBe("none");
  });

  it("lets rank 4 (level 15) land with weight: no upward overshoot, and a sink", () => {
    const plan = rankUpPlanFor(15, 14);

    expect(plan.pop).toBe(1);
    expect(plan.arrival.sinkPt).toBe(5);
  });

  it("starts an arrival after the snap and ends it before the button needs attention", () => {
    for (const start of ARRIVAL_RANKS) {
      const { arrival } = rankUpPlanFor(start, start - 1);
      expect(arrival.atMs).toBeGreaterThanOrEqual(0);
      expect(arrival.atMs + arrival.durationMs).toBeLessThan(800);
    }
  });
});

describe("rank ticks", () => {
  it("keeps every ring of ticks an exact multiple of the one before, so the old ticks stay where they were", () => {
    const counts = RANK_STARTS.map(start => RANK_LOOK[start].ticks).filter(count => count > 0);
    for (let index = 1; index < counts.length; index++) {
      expect(counts[index] % counts[index - 1]).toBe(0);
    }
  });
});

describe("every rank's arrival", () => {
  const NEW_RANKS = [5, 10, 15, 20, 30, 40, 50, 60, 75, 90, 100];

  it("gives all eleven new ranks their own arrival, each a different kind", () => {
    const kinds = NEW_RANKS.map(start => rankUpPlanFor(start, start - 1).arrival.kind);

    expect(new Set(kinds).size).toBe(11);
  });

  it("only hides pieces that rank really has", () => {
    for (const start of NEW_RANKS) {
      const { arrival, look } = rankUpPlanFor(start, start - 1);
      const hides = arrival.hides;
      if (hides.rim)          expect(look.rim).toBe("light");
      if (hides.rays)         expect(look.rays).toBeTruthy();
      if (hides.secondHalo)   expect(look.secondHalo).toBeTruthy();
      if (hides.sheenStripe)  expect(look.sheenStripe).toBe(true);
      if (hides.longTicks)    expect(look.longTickEvery).toBeGreaterThan(0);
      if (hides.sparkles)     expect(look.sparkles).toBeTruthy();
      if (hides.underline)    expect(look.underline).toBe(true);
      if (hides.topWash)      expect(look.topWash).toBe(true);
      if (hides.corners)      expect(look.frame).toBe("double-corners");
      if (hides.innerLine)    expect(["double", "double-corners"]).toContain(look.frame);
      if (hides.outerRim === "gold") expect(look.outerRim).toBe("gold");
    }
  });

  it("gives every star time to twinkle inside the arrival", () => {
    for (const start of [90, 100]) {
      const { arrival, look } = rankUpPlanFor(start, start - 1);
      const { fromMs, staggerMs, twinkleMs } = arrival.sparkles;
      expect(fromMs + (look.sparkles.count - 1) * staggerMs + twinkleMs).toBeLessThanOrEqual(arrival.durationMs);
    }
  });

  it("keeps every timed window within the arrival, in order", () => {
    const { arrival } = rankUpPlanFor(100, 99);
    const windows = [arrival.underline, arrival.topWash, ...arrival.corners];

    for (const [from, to] of windows) {
      expect(from).toBeGreaterThanOrEqual(0);
      expect(to).toBeLessThanOrEqual(1);
      expect(from).toBeLessThan(to);
    }
  });

  it("makes a stall that still takes exactly the charge time", () => {
    const { arrival, chargeMs } = rankUpPlanFor(40, 39);

    expect(arrival.stall.holdMs + arrival.stall.pushMs).toBeLessThan(chargeMs);
  });

  it("lands rank 10 (level 75) as a single hit that deepens the overlay", () => {
    const { arrival } = rankUpPlanFor(75, 74);

    expect(arrival.hit).toBe(true);
    expect(arrival.deepenOverlay).toBe(true);
  });

  it("uses only the ray tiers that nest: 9, 17 and 33", () => {
    for (const start of [40, 50, 60, 75, 90, 100]) {
      expect([9, 17, 33]).toContain(rankUpPlanFor(start, start - 1).look.rays.count);
    }
  });
});
