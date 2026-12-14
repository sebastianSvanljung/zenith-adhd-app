import { RANK_LOOK, rankLookFor } from "../src/constants/rankLook";
import { getRankStart, getRankOrdinal, RANK_COUNT } from "../src/utils/ranks";

const RANK_START_LEVELS = [1, 5, 10, 15, 20, 30, 40, 50, 60, 75, 90, 100];

function usesGold(look) {
  return [look.outerRim, look.secondHalo, look.halo].includes("gold")
    || Boolean(look.sparkles?.gold) || look.underline || look.corners || look.pipRing === "gold";
}

describe("RANK_LOOK", () => {
  it("has exactly one entry for every rank", () => {
    expect(Object.keys(RANK_LOOK).map(Number).sort((first, second) => first - second)).toEqual(RANK_START_LEVELS);
  });

  it("numbers the ranks in order, matching the ladder", () => {
    for (const start of RANK_START_LEVELS) {
      expect(RANK_LOOK[start].ordinal).toBe(getRankOrdinal(start));
    }
    expect(RANK_LOOK[100].ordinal).toBe(RANK_COUNT);
  });

  it("never uses gold below level 90", () => {
    for (const start of RANK_START_LEVELS.filter(level => level < 90)) {
      expect(usesGold(RANK_LOOK[start])).toBe(false);
    }
  });

  it("uses gold from rank 11 (level 90) and on Tamiro", () => {
    expect(usesGold(RANK_LOOK[90])).toBe(true);
    expect(usesGold(RANK_LOOK[100])).toBe(true);
  });

  it("only ever grows: footprint, card tint and title size never shrink", () => {
    for (let index = 1; index < RANK_START_LEVELS.length; index++) {
      const below = RANK_LOOK[RANK_START_LEVELS[index - 1]];
      const here  = RANK_LOOK[RANK_START_LEVELS[index]];
      expect(here.footprint).toBeGreaterThanOrEqual(below.footprint);
      expect(here.cardTint).toBeGreaterThanOrEqual(below.cardTint);
      expect(here.titleSize).toBeGreaterThanOrEqual(below.titleSize);
      expect(here.ticks).toBeGreaterThanOrEqual(below.ticks);
    }
  });

  it("keeps the disc within the 320 point card", () => {
    for (const start of RANK_START_LEVELS) {
      expect(RANK_LOOK[start].footprint).toBeLessThanOrEqual(152);
    }
  });

  it("keeps Tamiro's card tint at the 30 percent the contrast was measured at", () => {
    expect(Math.max(...RANK_START_LEVELS.map(start => RANK_LOOK[start].cardTint))).toBe(0.30);
  });
});

describe("rankLookFor", () => {
  it("gives a level inside a rank that rank's look", () => {
    expect(rankLookFor(7)).toBe(RANK_LOOK[5]);
    expect(rankLookFor(29)).toBe(RANK_LOOK[20]);
  });

  it("gives the first level of a rank that rank's look", () => {
    for (const start of RANK_START_LEVELS) {
      expect(rankLookFor(start)).toBe(RANK_LOOK[start]);
      expect(getRankStart(start)).toBe(start);
    }
  });

  it("gives Tamiro's look to every level past 100", () => {
    expect(rankLookFor(101)).toBe(RANK_LOOK[100]);
    expect(rankLookFor(400)).toBe(RANK_LOOK[100]);
  });
});
