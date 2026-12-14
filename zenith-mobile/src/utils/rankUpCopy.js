import { getRankTitle, getRankMention, getNextRank, isNewRank, isTopRank, getRankOrdinal } from "./ranks";

/**
 * The words on the rank level-up card. `previousLevel` is where the session
 * started, so a jump over a rank boundary (4 to 6) still counts as a new rank.
 *
 * @param {number} level
 * @param {number} [previousLevel]
 * @returns {{ eyebrow: string | null, title: string, sub: string, button: string, isNewRank: boolean, ordinal: number }}
 */
export function rankUpCopy(level, previousLevel = level - 1) {
  const title   = getRankTitle(level);
  const next    = getNextRank(level);
  const newRank = isNewRank(level, previousLevel);
  const ordinal = getRankOrdinal(level);
  const eyebrow = isTopRank(level) ? "Last rank" : "New rank";

  if (newRank && !next) {
    return { eyebrow, title, sub: `Level ${level}. You reached the top`, button: "Keep going", isNewRank: true, ordinal };
  }

  if (newRank) {
    return {
      eyebrow,
      title,
      sub:       `Level ${level}. Next is ${getRankMention(next.minLevel)} at ${next.minLevel}`,
      button:    "Keep going",
      isNewRank: true,
      ordinal,
    };
  }

  if (!next) {
    return { eyebrow: null, title, sub: `Level ${level}. Still climbing past the top`, button: "Keep going", isNewRank: false, ordinal };
  }

  const levelsToGo = next.minLevel - level;
  return {
    eyebrow:   null,
    title,
    sub:       `${levelsToGo} ${levelsToGo === 1 ? "level" : "levels"} to ${getRankMention(next.minLevel)}`,
    button:    "Nice",
    isNewRank: false,
    ordinal,
  };
}
