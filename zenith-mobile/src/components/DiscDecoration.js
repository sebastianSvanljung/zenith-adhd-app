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

// Each mark below is its own piece, so a rank's one new mark can be drawn on a
// layer of its own and animated in, while the rest stay still.

/** The thin ring just inside the disc's edge. */
export function InnerRingArt({ size }) {
  return <Circle cx={size / 2} cy={size / 2} r={size * DISC_SHARE * 0.8} fill="none" stroke={COLORS.white} strokeOpacity={0.5} strokeWidth={1} />;
}

/** The ring just outside the disc, white or gold. */
export function OuterRimArt({ size, color = "white" }) {
  return <Circle cx={size / 2} cy={size / 2} r={size * RANK_GEOMETRY.outerRim} fill="none" strokeWidth={1.5} {...strokeFor(color, 0.6)} />;
}

/** The halo, or the second halo just outside it. */
export function HaloArt({ size, color = "white", second = false }) {
  const radius = size * (second ? RANK_GEOMETRY.secondHalo : RANK_GEOMETRY.halo);
  return <Circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={1} {...strokeFor(color, second ? 0.3 : 0.45)} />;
}

/**
 * The marks round the disc. `count` is how many positions there are in all, and
 * `only` draws just some of them: "even" is the marks a smaller ring would have had,
 * "odd" the ones added by doubling. Every `longEvery`th one (if set) is longer.
 * `group` ({ index, of }) draws only one of `of` equal shares of the odd ones, for
 * ticks that arrive in turns, and `longOnly` draws only the long ones.
 */
export function TicksArt({ size, count, only = "all", group = null, longOnly = false, longEvery = 0, rankGeometry = true }) {
  const center = size / 2;
  const radius = size * DISC_SHARE;

  return Array.from({ length: count }).map((_, index) => {
    if (only === "even" && index % 2 !== 0) return null;
    if (only === "odd" && index % 2 !== 1) return null;
    if (group && ((index - 1) / 2) % group.of !== group.index) return null;

    const angle  = (index / count) * 2 * Math.PI;
    const isLong = rankGeometry && longEvery > 0 && index % longEvery === 0;
    if (longOnly && !isLong) return null;
    // A long-only layer draws just the part beyond the short tick, so nothing is stroked twice.
    const inner  = rankGeometry ? size * (longOnly ? RANK_GEOMETRY.tickEnd : RANK_GEOMETRY.tickStart) : radius + size * 0.05;
    const outer  = rankGeometry ? size * (isLong ? RANK_GEOMETRY.longTickEnd : RANK_GEOMETRY.tickEnd) : radius + size * 0.1;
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
  });
}

/**
 * An achievement's decoration is { innerRing, ticks, halo }. A rank's adds
 * { rankGeometry: true, outerRim, longTickEvery, secondHalo } and lets the halos
 * and the outer rim be "white" or "gold". `ticksShown` is "none" or "even" when a
 * rank's ticks are being animated in on a layer of their own.
 *
 * @typedef {{
 *   innerRing: boolean, ticks: number, halo: boolean | string | null,
 *   rankGeometry?: boolean, outerRim?: string | null, longTickEvery?: number, secondHalo?: string | null,
 *   ticksShown?: "all" | "even" | "none",
 * }} Decoration
 */

/**
 * The inner ring, ticks, rims and halos that mark a disc as more important. Draws
 * inside an <Svg> that is `size` wide, around a disc of radius `size * DISC_SHARE`.
 *
 * @param {{ size: number, decoration: Decoration }} props
 */
export default function DiscDecoration({ size, decoration }) {
  const rank      = Boolean(decoration.rankGeometry);
  const haloColor = decoration.halo === "gold" ? "gold" : "white";
  const ticksShown = decoration.ticksShown ?? "all";

  return (
    <>
      {decoration.innerRing && <InnerRingArt size={size} />}
      {rank && decoration.outerRim && <OuterRimArt size={size} color={decoration.outerRim} />}
      {ticksShown !== "none" && (
        <TicksArt
          size={size}
          count={decoration.ticks}
          only={ticksShown === "even" ? "even" : "all"}
          longEvery={decoration.longTickEvery ?? 0}
          rankGeometry={rank}
        />
      )}
      {decoration.halo && (rank ? <HaloArt size={size} color={haloColor} /> : (
        <Circle cx={size / 2} cy={size / 2} r={size * 0.485} fill="none" strokeWidth={1} {...strokeFor(haloColor, 0.45)} />
      ))}
      {rank && decoration.secondHalo && <HaloArt size={size} color={decoration.secondHalo} second />}
    </>
  );
}
