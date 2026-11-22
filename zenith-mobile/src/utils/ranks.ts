type Rank = {
  minLevel: number;
  name: string;
};

const RANKS: Rank[] = [
  { minLevel: 100, name: "TAMIRO"    },
  { minLevel:  90, name: "ASCENDANT" },
  { minLevel:  75, name: "DOMINANT"  },
  { minLevel:  60, name: "MASTERFUL" },
  { minLevel:  50, name: "RESOLUTE"  },
  { minLevel:  40, name: "TENACIOUS" },
  { minLevel:  30, name: "SHARP"     },
  { minLevel:  20, name: "DRIVEN"    },
  { minLevel:  15, name: "ANCHORED"  },
  { minLevel:  10, name: "STEADY"    },
  { minLevel:   5, name: "STARTER"   },
  { minLevel:   1, name: "DRIFTER"   },
];

export function getRankName(level: number): string {
  for (const rank of RANKS) {
    if (level >= rank.minLevel) return rank.name;
  }
  return "INITIATE";
}


// "DRIFTER" as "Drifter", for titles that are not set in capitals.
export function getRankTitle(level: number): string {
  const name = getRankName(level);
  return name.charAt(0) + name.slice(1).toLowerCase();
}

// The first rank above this level, or null at the top.
export function getNextRank(level: number): Rank | null {
  return [...RANKS].reverse().find(rank => rank.minLevel > level) ?? null;
}

// True when reaching `level` moved the person into a new rank. A session can jump
// several levels, so this compares with where the person started, not level - 1.
export function isNewRank(level: number, previousLevel: number = level - 1): boolean {
  return level > 1 && getRankName(level) !== getRankName(previousLevel);
}

export const RANK_COUNT = RANKS.length;

// Where a level sits on the ladder: 1 for Drifter up to 12 for Tamiro.
export function getRankOrdinal(level: number): number {
  const reachedAt = RANKS.findIndex(rank => level >= rank.minLevel);
  return reachedAt === -1 ? 1 : RANK_COUNT - reachedAt;
}

// The level at which this level's rank starts (1, 5, 10 ... 100).
export function getRankStart(level: number): number {
  return RANKS.find(rank => level >= rank.minLevel)?.minLevel ?? 1;
}
