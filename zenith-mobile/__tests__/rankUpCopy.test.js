import { rankUpCopy } from "../src/utils/rankUpCopy";
import { getRankTitle, getRankMention, getNextRank, isNewRank, isTopRank, getRankOrdinal, getRankStart, RANK_COUNT } from "../src/utils/ranks";

describe("rank helpers", () => {
  it("titles a rank by its number, and only the last rank by name", () => {
    expect(getRankTitle(3)).toBe("Rank 1");
    expect(getRankTitle(5)).toBe("Rank 2");
    expect(getRankTitle(99)).toBe("Rank 11");
    expect(getRankTitle(100)).toBe("Tamiro");
  });

  it("writes a rank inside a sentence with a lower-case number, but keeps the capital on Tamiro", () => {
    expect(getRankMention(5)).toBe("rank 2");
    expect(getRankMention(100)).toBe("Tamiro");
  });

  it("knows which level is the last rank", () => {
    expect(isTopRank(99)).toBe(false);
    expect(isTopRank(100)).toBe(true);
    expect(isTopRank(250)).toBe(true);
  });

  it("finds the next rank above a level", () => {
    expect(getNextRank(3)).toEqual({ minLevel: 5 });
    expect(getNextRank(5)).toEqual({ minLevel: 10 });
  });

  it("has no next rank at the top", () => {
    expect(getNextRank(100)).toBeNull();
  });

  it("knows when a level is the first of a new rank", () => {
    expect(isNewRank(5)).toBe(true);
    expect(isNewRank(6)).toBe(false);
    expect(isNewRank(10)).toBe(true);
  });

  it("counts a jump over a rank boundary as a new rank", () => {
    expect(isNewRank(6, 4)).toBe(true);
    expect(isNewRank(7, 6)).toBe(false);
  });

  it("numbers the ranks 1 to 12", () => {
    expect(RANK_COUNT).toBe(12);
    expect(getRankOrdinal(1)).toBe(1);
    expect(getRankOrdinal(4)).toBe(1);
    expect(getRankOrdinal(5)).toBe(2);
    expect(getRankOrdinal(99)).toBe(11);
    expect(getRankOrdinal(100)).toBe(12);
    expect(getRankOrdinal(250)).toBe(12);
  });

  it("finds where a level's rank starts", () => {
    expect(getRankStart(3)).toBe(1);
    expect(getRankStart(29)).toBe(20);
    expect(getRankStart(150)).toBe(100);
  });
});

const OLD_RANK_NAMES = /Drifter|Starter|Steady|Anchored|Driven|Sharp|Tenacious|Resolute|Masterful|Dominant|Ascendant/;

describe("rankUpCopy", () => {
  it("is short and quiet for an ordinary step", () => {
    expect(rankUpCopy(3)).toEqual({
      eyebrow: null, title: "Rank 1", sub: "2 levels to rank 2", button: "Nice", isNewRank: false, ordinal: 1,
    });
  });

  it("says level in the singular when one level is left", () => {
    expect(rankUpCopy(4).sub).toBe("1 level to rank 2");
  });

  it("announces a new rank, which one it is, and the one after it", () => {
    expect(rankUpCopy(5)).toEqual({
      eyebrow: "New rank", title: "Rank 2", sub: "Level 5. Next is rank 3 at 10",
      button: "Keep going", isNewRank: true, ordinal: 2,
    });
  });

  it("treats a jump from 4 to 6 as reaching rank 2", () => {
    const copy = rankUpCopy(6, 4);

    expect(copy.isNewRank).toBe(true);
    expect(copy.title).toBe("Rank 2");
  });

  it("shows only the highest rank when a jump crosses two", () => {
    expect(rankUpCopy(16, 9).title).toBe("Rank 4");
  });

  it("states a fact when reaching the final rank", () => {
    expect(rankUpCopy(100)).toEqual({
      eyebrow: "Last rank", title: "Tamiro", sub: "Level 100. You reached the top",
      button: "Keep going", isNewRank: true, ordinal: 12,
    });
  });

  it("is an ordinary step past the final rank, never a new rank again", () => {
    const copy = rankUpCopy(101);

    expect(copy.isNewRank).toBe(false);
    expect(copy.eyebrow).toBeNull();
    expect(copy.title).toBe("Tamiro");
    expect(copy.sub).toBe("Level 101. Still climbing past the top");
  });

  it("never names a rank except Tamiro", () => {
    for (let level = 1; level <= 101; level++) {
      const copy = rankUpCopy(level);
      expect(copy.title).toMatch(/^(Rank \d+|Tamiro)$/);
      expect(copy.sub).not.toMatch(OLD_RANK_NAMES);
    }
  });

  it("uses no emoji and no em dash", () => {
    for (const level of [2, 3, 4, 5, 9, 10, 99, 100, 101]) {
      const copy = rankUpCopy(level);
      expect(`${copy.title} ${copy.sub} ${copy.button} ${copy.eyebrow ?? ""}`).not.toMatch(/[—\u{1F300}-\u{1FAFF}]/u);
    }
  });
});
