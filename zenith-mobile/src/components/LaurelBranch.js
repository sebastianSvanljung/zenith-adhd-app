import React from "react";
import Svg, { G, Path } from "react-native-svg";
import { COLORS } from "../constants/colors";

// The branch is drawn in a square this many times the disc's footprint, centred on it,
// because react-native-svg clips at its own edge and the wreath is wider than the disc.
export const LAUREL_AREA_SHARE = 1.45;

const RADIUS_SHARE   = 0.58;
// Degrees counter-clockwise from 3 o'clock: from just left of the bottom to the upper left.
const STEM_FROM      = 258;
const STEM_TO        = 122;
const LEAF_NODES     = 7;
const LEAF_SPREAD    = 32;
const TIP_SHARE      = 0.09;

// A leaf of the given length lying along the x axis, from its stalk to its point.
function leafPath(length) {
  return `M0 0 C ${0.25 * length} ${-0.273 * length}, ${0.7 * length} ${-0.252 * length}, ${length} 0 `
    + `C ${0.7 * length} ${0.252 * length}, ${0.25 * length} ${0.273 * length}, 0 0 Z`;
}

/**
 * One branch of the laurel wreath round the Prestige seal. The right branch is the left
 * one mirrored.
 *
 * @param {{ footprint: number, mirrored?: boolean }} props
 */
export default function LaurelBranch({ footprint, mirrored = false }) {
  const size   = footprint * LAUREL_AREA_SHARE;
  const radius = footprint * RADIUS_SHARE;

  const pointAt = (degrees) => {
    const radians = (degrees * Math.PI) / 180;
    return { x: size / 2 + radius * Math.cos(radians), y: size / 2 - radius * Math.sin(radians) };
  };
  // The direction along the stem, towards its tip, as an SVG rotation.
  const headingAt = (degrees) => {
    const radians = (degrees * Math.PI) / 180;
    return (Math.atan2(Math.cos(radians), Math.sin(radians)) * 180) / Math.PI;
  };

  const leaves = Array.from({ length: LEAF_NODES }).flatMap((_, index) => {
    const progress = index / LEAF_NODES;
    const degrees  = STEM_FROM - (STEM_FROM - STEM_TO) * progress;
    const length   = footprint * (0.13 - 0.05 * progress);
    return [
      { degrees, length, turn: -LEAF_SPREAD, opacity: 1 },
      { degrees, length, turn: LEAF_SPREAD,  opacity: 0.75 },
    ];
  });
  leaves.push({ degrees: STEM_TO, length: footprint * TIP_SHARE, turn: 0, opacity: 1 });

  const start = pointAt(STEM_FROM);
  const end   = pointAt(STEM_TO);

  return (
    <Svg width={size} height={size}>
      <G transform={mirrored ? `translate(${size} 0) scale(-1 1)` : undefined}>
        <Path d={`M ${start.x} ${start.y} A ${radius} ${radius} 0 0 1 ${end.x} ${end.y}`} fill="none" stroke={COLORS.gold} strokeWidth={1.5} strokeOpacity={0.8} />
        {leaves.map((leaf, index) => {
          const stalk = pointAt(leaf.degrees);
          return (
            <Path
              key={index}
              d={leafPath(leaf.length)}
              fill={COLORS.gold}
              fillOpacity={leaf.opacity}
              transform={`translate(${stalk.x} ${stalk.y}) rotate(${headingAt(leaf.degrees) + leaf.turn})`}
            />
          );
        })}
      </G>
    </Svg>
  );
}
