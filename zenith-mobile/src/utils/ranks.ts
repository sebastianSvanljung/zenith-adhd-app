type Rank = {
  minLevel: number;
};

// Only the last rank has a name. Every other rank is shown by its number, so the
// ladder never needs invented titles.
const TOP_RANK_NAME = "Tamiro";

// Highest first, because the lookups below walk down from the top.
const RANKS: Rank[] = [
  { minLevel: 100 },
  { minLevel:  90 },
  { minLevel:  75 },
  { minLevel:  60 },
  { minLevel:  50 },
  { minLevel:  40 },
  { minLevel:  30 },
  { minLevel:  20 },
  { minLevel:  15 },
  { minLevel:  10 },
  { minLevel:   5 },
  { minLevel:   1 },
];

export const RANK_COUNT = RANKS.length;

// Where a level sits on the ladder: 1 for levels 1 to 4, up to 12 for Tamiro.
export function getRankOrdinal(level: number): number {
  const reachedAt = RANKS.findIndex(rank => level >= rank.minLevel);
  return reachedAt === -1 ? 1 : RANK_COUNT - reachedAt;
}

// The level at which this level's rank starts (1, 5, 10 ... 100).
export function getRankStart(level: number): number {
  return RANKS.find(rank => level >= rank.minLevel)?.minLevel ?? 1;
}

export function isTopRank(level: number): boolean {
  return getRankOrdinal(level) === RANK_COUNT;
}

// "Rank 3" for a title, or "Tamiro" for the last rank.
export function getRankTitle(level: number): string {
  return isTopRank(level) ? TOP_RANK_NAME : `Rank ${getRankOrdinal(level)}`;
}

// The same rank written in the middle of a sentence: "rank 3", but "Tamiro" keeps its capital.
export function getRankMention(level: number): string {
  return isTopRank(level) ? TOP_RANK_NAME : `rank ${getRankOrdinal(level)}`;
}

// The first rank above this level, or null at the top.
export function getNextRank(level: number): Rank | null {
  return [...RANKS].reverse().find(rank => rank.minLevel > level) ?? null;
}

// True when reaching `level` moved the person into a new rank. A session can jump
// several levels, so this compares with where the person started, not level - 1.
export function isNewRank(level: number, previousLevel: number = level - 1): boolean {
  return level > 1 && getRankStart(level) !== getRankStart(previousLevel);
}
