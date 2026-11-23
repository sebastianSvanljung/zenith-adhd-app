import React from "react";
import { View, Animated, StyleSheet } from "react-native";
import Svg, { Line, Defs, RadialGradient, Stop, Circle } from "react-native-svg";
import { COLORS } from "../constants/colors";

const MAX_BLOOM_SIZE = 316;

// The fan of rays runs from 200 degrees round the top to 20 degrees below the
// other side, measured counter-clockwise from the 3 o'clock position. Rays sit on
// a grid of 33 places. A tier of 9 uses every 4th place, a tier of 17 every 2nd, and
// a tier of 33 all of them, so each tier contains the one before it.
const RAY_FAN_START = 200;
const RAY_FAN_END   = -20;
const RAY_GRID      = 33;
const LONG_RAY_EVERY = 4;

// Where the stars sit, in degrees clockwise from straight up, and how far out as a
// share of the disc's footprint.
const SPARKLE_ANGLES = {
  4: [300, 330, 30, 60],
  8: [285, 305, 325, 345, 15, 35, 55, 75],
};
const SPARKLE_DISTANCES = [0.70, 0.76];
const SPARKLE_SIZE      = 10;

/**
 * The rays alone, as shapes to draw inside an <Svg> twice the footprint wide.
 * `only` picks "old" (the previous tier's rays) or "new" (the ones this tier
 * adds), for a rank whose new rays arrive on their own layer.
 */
export function RaysArt({ rays, footprint, only = "all" }) {
  const center = footprint;
  const stride = (RAY_GRID - 1) / (rays.count - 1);
  const step   = (RAY_FAN_START - RAY_FAN_END) / (RAY_GRID - 1);

  return Array.from({ length: rays.count }).map((_, index) => {
    const place = index * stride;
    const isNew = place % (stride * 2) !== 0;
    if (only === "old" && isNew) return null;
    if (only === "new" && !isNew) return null;

    const radians = ((RAY_FAN_START - place * step) * Math.PI) / 180;
    const reach   = place % LONG_RAY_EVERY === 0 ? 0.66 : 0.58;
    return (
      <Line
        key={place}
        x1={center + Math.cos(radians) * footprint * 0.5}
        y1={center - Math.sin(radians) * footprint * 0.5}
        x2={center + Math.cos(radians) * footprint * reach}
        y2={center - Math.sin(radians) * footprint * reach}
        stroke={COLORS.white}
        strokeOpacity={rays.opacity}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    );
  });
}

/** A transparent area twice the footprint wide, centred on the disc, for rays to be drawn in. */
export function RayArea({ footprint, style = null, children }) {
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ position: "absolute", left: -footprint / 2, top: -footprint / 2, width: footprint * 2, height: footprint * 2 }, style]}
    >
      <Svg width={footprint * 2} height={footprint * 2}>{children}</Svg>
    </Animated.View>
  );
}

/**
 * The rays behind a rank's disc. `hide` leaves some out because they are arriving
 * on a layer of their own: "all" for every ray, "new" for only the newest tier.
 *
 * @param {{ look: { rays: { count: number, opacity: number } | null }, footprint: number, hide?: "all" | "new" | null }} props
 */
export function RankBackdrop({ look, footprint, hide = null }) {
  if (!look.rays || hide === "all") return null;

  return (
    <RayArea footprint={footprint}>
      <RaysArt rays={look.rays} footprint={footprint} only={hide === "new" ? "old" : "all"} />
    </RayArea>
  );
}

// One four-point star: two thin crossing bars. `reveal` runs 0 to 1: the star grows
// past full size, turns a quarter, and settles.
function Star({ x, y, gold, reveal }) {
  const bar = [styles.bar, { backgroundColor: gold ? COLORS.gold : COLORS.white, opacity: gold ? 1 : 0.6 }];

  return (
    <Animated.View style={{
      position: "absolute", left: x - SPARKLE_SIZE / 2, top: y - SPARKLE_SIZE / 2, width: SPARKLE_SIZE, height: SPARKLE_SIZE,
      transform: [
        { scale:  reveal.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1.3, 1] }) },
        { rotate: reveal.interpolate({ inputRange: [0, 1], outputRange: ["-45deg", "0deg"] }) },
      ],
    }}>
      <View style={[...bar, { left: 0, top: SPARKLE_SIZE / 2 - 0.75, width: SPARKLE_SIZE, height: 1.5 }]} />
      <View style={[...bar, { top: 0, left: SPARKLE_SIZE / 2 - 0.75, height: SPARKLE_SIZE, width: 1.5 }]} />
    </Animated.View>
  );
}

/**
 * The stars round the disc. `reveals` is one Animated value (or interpolation) per
 * star, each running 0 to 1, so they can twinkle in one after another. Pass values
 * that are already 1 for a still card.
 *
 * @param {{ sparkles: { count: number, gold: boolean }, footprint: number, reveals: (Animated.Value | Animated.AnimatedInterpolation<number>)[] }} props
 */
export function SparkleStars({ sparkles, footprint, reveals }) {
  const center = footprint / 2;

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      {SPARKLE_ANGLES[sparkles.count].map((degrees, index) => {
        const radians  = (degrees * Math.PI) / 180;
        const distance = footprint * SPARKLE_DISTANCES[index % 2 === 0 || sparkles.count === 4 ? 0 : 1];
        return (
          <Star
            key={index}
            x={center + Math.sin(radians) * distance}
            y={center - Math.cos(radians) * distance}
            gold={sparkles.gold}
            reveal={reveals[index]}
          />
        );
      })}
    </View>
  );
}

/**
 * The glow behind the disc. `opacity` is an Animated.Value so the glow can swell
 * at the moment of the snap and settle back to the rank's resting level.
 *
 * @param {{ footprint: number, ratio: number, color: string, opacity: Animated.Value }} props
 */
export function RankBloom({ footprint, ratio, color, opacity }) {
  const size = Math.min(footprint * ratio, MAX_BLOOM_SIZE);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.bloom, { width: size, height: size, left: (footprint - size) / 2, top: (footprint - size) / 2, opacity }]}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="rankBloom" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor={color} stopOpacity="1" />
            <Stop offset="100%" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#rankBloom)" />
      </Svg>
    </Animated.View>
  );
}

export const SPARKLE_COUNTS = Object.keys(SPARKLE_ANGLES).map(Number);

const styles = StyleSheet.create({
  bloom: { position: "absolute" },
  bar:   { position: "absolute", borderRadius: 1 },
});
