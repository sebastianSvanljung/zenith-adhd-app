import React from "react";
import { Circle, Line } from "react-native-svg";
import { COLORS } from "../constants/colors";

// The disc is this share of its footprint; the rest is room for ticks and a halo.
export const DISC_SHARE = 0.38;

// Where a rank card's marks sit, as shares of the footprint. The outer rim comes
// first, so the ticks sit just outside it and stay clear of it.
const RANK_GEOMETRY = { outerRim: 0.425, tickStart: 0.445, tickEnd: 0.47, longTickEnd: 0.49, halo: 0.485, secondHalo: 0.497 };

function strokeFor(color, whiteOpacity) {
  return color === "gold"
    ? { stroke: COLORS.gold, strokeOpacity: 1 }
    : { stroke: COLORS.white, strokeOpacity: whiteOpacity };
}

/**
 * An achievement's decoration is { innerRing, ticks, halo }. A rank's adds
 * { rankGeometry: true, outerRim, longTickEvery, secondHalo } and lets the halos
 * and the outer rim be "white" or "gold".
 *
 * @typedef {{
 *   innerRing: boolean, ticks: number, halo: boolean | string | null,
 *   rankGeometry?: boolean, outerRim?: string | null, longTickEvery?: number, secondHalo?: string | null,
 * }} Decoration
 */

/**
 * The inner ring, ticks, rims and halos that mark a disc as more important. Draws
 * inside an <Svg> that is `size` wide, around a disc of radius `size * DISC_SHARE`.
 *
 * @param {{ size: number, decoration: Decoration }} props
 */
export default function DiscDecoration({ size, decoration }) {
  const center = size / 2;
  const radius = size * DISC_SHARE;
  const rank   = Boolean(decoration.rankGeometry);
  const haloColor = decoration.halo === "gold" ? "gold" : "white";

  return (
    <>
      {decoration.innerRing && (
        <Circle cx={center} cy={center} r={radius * 0.8} fill="none" stroke={COLORS.white} strokeOpacity={0.5} strokeWidth={1} />
      )}

      {rank && decoration.outerRim && (
        <Circle cx={center} cy={center} r={size * RANK_GEOMETRY.outerRim} fill="none" strokeWidth={1.5} {...strokeFor(decoration.outerRim, 0.6)} />
      )}

      {Array.from({ length: decoration.ticks }).map((_, index) => {
        const angle  = (index / decoration.ticks) * 2 * Math.PI;
        const isLong = rank && decoration.longTickEvery > 0 && index % decoration.longTickEvery === 0;
        const inner  = rank ? size * RANK_GEOMETRY.tickStart : radius + size * 0.05;
        const outer  = rank ? size * (isLong ? RANK_GEOMETRY.longTickEnd : RANK_GEOMETRY.tickEnd) : radius + size * 0.1;
        return (
          <Line
            key={index}
            x1={center + Math.cos(angle) * inner}
            y1={center + Math.sin(angle) * inner}
            x2={center + Math.cos(angle) * outer}
            y2={center + Math.sin(angle) * outer}
            stroke={COLORS.white}
            strokeOpacity={0.8}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        );
      })}

      {decoration.halo && (
        <Circle cx={center} cy={center} r={size * (rank ? RANK_GEOMETRY.halo : 0.485)} fill="none" strokeWidth={1} {...strokeFor(haloColor, 0.45)} />
      )}

      {rank && decoration.secondHalo && (
        <Circle cx={center} cy={center} r={size * RANK_GEOMETRY.secondHalo} fill="none" strokeWidth={1} {...strokeFor(decoration.secondHalo, 0.3)} />
      )}
    </>
  );
}
