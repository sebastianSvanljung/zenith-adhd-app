import React from "react";
import { View, Animated, StyleSheet } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { COLORS } from "../constants/colors";
import { InnerRingArt, OuterRimArt, HaloArt, TicksArt, DISC_SHARE } from "./DiscDecoration";
import { SheenStripeArt } from "./LitDisc";
import { RaysArt, RayArea } from "./RankBackdrop";

const SLASH_THICKNESS = 2;
const SLASH_ANGLE_DEG = 35;
const RATCHET_GROUPS  = 3;
const RATCHET_STEP_MS = 90;
const RATCHET_TURN_MS = 200;
const COMET_RING_SHARE = 0.52;
const COMET_TRAIL = [{ size: 6, opacity: 0.7, behind: 10 }, { size: 5, opacity: 0.45, behind: 20 }, { size: 4, opacity: 0.25, behind: 30 }];

/**
 * A 0 to 1 value that stays 0 until `from` and reaches 1 at `to`, both as shares
 * (0 to 1) of the arrival, so one arrival value can run several pieces in turn.
 *
 * @param {Animated.Value} progress
 * @param {number} from
 * @param {number} to
 */
export function windowOf(progress, from, to) {
  return progress.interpolate({ inputRange: [0, from, Math.max(to, from + 0.001), 1], outputRange: [0, 0, 1, 1], extrapolate: "clamp" });
}

// One of the disc's marks on a layer of its own, so it can be moved and faded
// without touching anything else. It starts invisible: the progress value begins
// at 0, and every interpolation below gives the invisible state at 0.
function ArtLayer({ footprint, style, children }) {
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ position: "absolute", left: 0, top: 0, width: footprint, height: footprint }, style]}
    >
      <Svg width={footprint} height={footprint}>{children}</Svg>
    </Animated.View>
  );
}

function shift(progress, from, to) {
  return progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
}

// A thin pale line that crosses the disc once, clipped to the disc's edge.
function Slash({ footprint, progress }) {
  const diameter = footprint * DISC_SHARE * 2;
  const offset   = (footprint - diameter) / 2;

  return (
    <View
      pointerEvents="none"
      style={[styles.clip, { top: offset, left: offset, width: diameter, height: diameter, borderRadius: diameter / 2 }]}
    >
      <Animated.View style={{
        width:           SLASH_THICKNESS,
        height:          diameter * 1.6,
        backgroundColor: COLORS.white,
        opacity:         progress.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 0.9, 0.9, 0] }),
        transform:       [{ translateX: shift(progress, -diameter * 0.6, diameter * 0.6) }, { rotate: `${SLASH_ANGLE_DEG}deg` }],
      }} />
    </View>
  );
}

// A bright dot with three fading dots behind it that laps the ring round the disc once.
function Comet({ footprint, progress, color }) {
  const ringRadius = footprint * COMET_RING_SHARE;
  const center     = footprint / 2;

  const dot = (size, opacity, behindPt, key) => {
    const angle = -(behindPt / ringRadius);
    return (
      <View
        key={key}
        style={{
          position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity,
          left: center + Math.sin(angle) * ringRadius - size / 2,
          top:  center - Math.cos(angle) * ringRadius - size / 2,
        }}
      />
    );
  };

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute", left: 0, top: 0, width: footprint, height: footprint,
        opacity:   progress.interpolate({ inputRange: [0, 0.03, 0.97, 1], outputRange: [0, 1, 1, 0] }),
        transform: [{ rotate: shift(progress, "0deg", "360deg") }],
      }}
    >
      {dot(8, 1, 0, "head")}
      {COMET_TRAIL.map((trail, index) => dot(trail.size, trail.opacity, trail.behind, index))}
    </Animated.View>
  );
}

/**
 * The one new piece of art a rank brings, arriving in its own way. `progress` runs
 * from 0 to 1 over the arrival; the still disc leaves this piece out, so it never
 * plays on top of a copy that is already there.
 *
 * `steadyProgress` runs over the same time without easing, for movement that should
 * travel at an even speed, such as a slash across the disc.
 *
 * @param {{
 *   kind: string,
 *   look: { ticks: number, longTickEvery: number, rays: { count: number, opacity: number } | null },
 *   footprint: number,
 *   progress: Animated.Value,
 *   steadyProgress: Animated.Value,
 *   color: string,
 *   rimColor: string,
 * }} props
 */
export default function RankArrival({ kind, look, footprint, progress, steadyProgress, color, rimColor }) {
  switch (kind) {
    case "kindle":
      return (
        <ArtLayer footprint={footprint} style={{ opacity: progress, transform: [{ scale: shift(progress, 1.3, 1) }] }}>
          <InnerRingArt size={footprint} />
        </ArtLayer>
      );

    case "click":
      return (
        <ArtLayer footprint={footprint} style={{ opacity: progress, transform: [{ rotate: shift(progress, "-30deg", "0deg") }] }}>
          <TicksArt size={footprint} count={look.ticks} />
        </ArtLayer>
      );

    case "weight":
      return (
        <ArtLayer footprint={footprint} style={{ opacity: progress.interpolate({ inputRange: [0, 0.001, 1], outputRange: [0, 1, 1] }), transform: [{ scale: shift(progress, 1.2, 1) }] }}>
          <OuterRimArt size={footprint} />
        </ArtLayer>
      );

    case "spinup":
      return (
        <ArtLayer
          footprint={footprint}
          style={{
            opacity:   progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
            transform: [{ rotate: shift(progress, "-180deg", "0deg") }],
          }}
        >
          <TicksArt size={footprint} count={look.ticks} only="odd" />
        </ArtLayer>
      );

    case "cut":
      return (
        <>
          <ArtLayer
            footprint={footprint}
            style={{
              opacity:   progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
              transform: [{ scale: shift(progress, 0.85, 1) }],
            }}
          >
            <HaloArt size={footprint} />
          </ArtLayer>
          <Slash footprint={footprint} progress={steadyProgress} />
        </>
      );

    case "pushthrough":
      return (
        <>
          <ArtLayer footprint={footprint} style={{ opacity: windowOf(progress, 0, 0.75) }}>
            <Circle cx={footprint / 2} cy={footprint / 2} r={footprint * DISC_SHARE} fill="none" stroke={rimColor} strokeOpacity={1} strokeWidth={2} />
          </ArtLayer>
          <RayArea footprint={footprint} style={{ opacity: progress, transform: [{ scale: shift(progress, 0.8, 1) }] }}>
            <RaysArt rays={look.rays} footprint={footprint} />
          </RayArea>
        </>
      );

    case "ratchet":
      return (
        <>
          {Array.from({ length: RATCHET_GROUPS }).map((_, group) => {
            const from = (group * RATCHET_STEP_MS) / 400;
            const to   = (group * RATCHET_STEP_MS + RATCHET_TURN_MS) / 400;
            const turn = windowOf(progress, from, to);
            return (
              <ArtLayer key={group} footprint={footprint} style={{ opacity: turn, transform: [{ rotate: shift(turn, "20deg", "0deg") }] }}>
                <TicksArt size={footprint} count={look.ticks} only="odd" group={{ index: group, of: RATCHET_GROUPS }} />
              </ArtLayer>
            );
          })}
          <RayArea footprint={footprint} style={{ opacity: windowOf(progress, 0.45, 1), transform: [{ scale: shift(windowOf(progress, 0.45, 1), 0.9, 1) }] }}>
            <RaysArt rays={look.rays} footprint={footprint} only="new" />
          </RayArea>
        </>
      );

    case "orbit":
      return (
        <>
          <ArtLayer footprint={footprint} style={{ opacity: windowOf(progress, 0.357, 0.786) }}>
            <SheenStripeArt size={footprint} />
          </ArtLayer>
          <Comet footprint={footprint} progress={progress} color={COLORS.white} />
        </>
      );

    case "command":
      return (
        <>
          <ArtLayer footprint={footprint} style={{ opacity: progress, transform: [{ scale: shift(progress, 1.1, 1) }] }}>
            <HaloArt size={footprint} second />
          </ArtLayer>
          <ArtLayer footprint={footprint} style={{ opacity: progress, transform: [{ scale: shift(progress, 0.96, 1) }] }}>
            <TicksArt size={footprint} count={look.ticks} longEvery={look.longTickEvery} longOnly />
          </ArtLayer>
        </>
      );

    case "rise":
      return (
        <ArtLayer footprint={footprint} style={{ opacity: windowOf(progress, 0, 0.45) }}>
          <OuterRimArt size={footprint} color="gold" />
        </ArtLayer>
      );

    case "name":
      return (
        <>
          <ArtLayer footprint={footprint} style={{ opacity: windowOf(progress, 0, 0.3) }}>
            <HaloArt size={footprint} color="gold" second />
          </ArtLayer>
          <RayArea footprint={footprint} style={{ opacity: windowOf(progress, 0.27, 0.62), transform: [{ scale: shift(windowOf(progress, 0.27, 0.62), 0.9, 1) }] }}>
            <RaysArt rays={look.rays} footprint={footprint} only="new" />
          </RayArea>
        </>
      );

    default:
      return null;
  }
}

const styles = StyleSheet.create({
  clip: {
    position:       "absolute",
    overflow:       "hidden",
    alignItems:     "center",
    justifyContent: "center",
  },
});
