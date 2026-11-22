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
    expect(plan.copy.title).toBe("Starter");
  });

  it("plays only the highest rank when a jump crosses two", () => {
    expect(rankUpPlanFor(16, 9).copy.title).toBe("Anchored");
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
