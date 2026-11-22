import React from "react";
import { View, Animated, StyleSheet } from "react-native";
import Svg, { Line, Defs, RadialGradient, Stop, Circle } from "react-native-svg";
import { COLORS } from "../constants/colors";

const MAX_BLOOM_SIZE = 316;

// Where the stars sit, in degrees clockwise from straight up, and how far out as a
// share of the disc's footprint.
const SPARKLE_ANGLES = {
  4: [300, 330, 30, 60],
  8: [285, 305, 325, 345, 15, 35, 55, 75],
};
const SPARKLE_DISTANCES = [0.70, 0.76];
const SPARKLE_SIZE      = 10;

// The fan of rays runs from 200 degrees round the top to 20 degrees below the
// other side, measured counter-clockwise from the 3 o'clock position.
const RAY_FAN_START = 200;
const RAY_FAN_END   = -20;

function Rays({ rays, footprint }) {
  const center = footprint;
  const step   = (RAY_FAN_START - RAY_FAN_END) / (rays.count - 1);

  return Array.from({ length: rays.count }).map((_, index) => {
    const radians = ((RAY_FAN_START - index * step) * Math.PI) / 180;
    const reach   = index % 2 === 0 ? 0.66 : 0.58;
    return (
      <Line
        key={index}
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

function Sparkles({ sparkles, footprint }) {
  const center = footprint;
  const stroke = sparkles.gold ? COLORS.gold : COLORS.white;
  const opacity = sparkles.gold ? 1 : 0.6;

  return SPARKLE_ANGLES[sparkles.count].map((degrees, index) => {
    const radians  = (degrees * Math.PI) / 180;
    const distance = footprint * SPARKLE_DISTANCES[index % 2 === 0 || sparkles.count === 4 ? 0 : 1];
    const x = center + Math.sin(radians) * distance;
    const y = center - Math.cos(radians) * distance;
    const half = SPARKLE_SIZE / 2;
    return (
      <React.Fragment key={index}>
        <Line x1={x - half} y1={y} x2={x + half} y2={y} stroke={stroke} strokeOpacity={opacity} strokeWidth={1.5} strokeLinecap="round" />
        <Line x1={x} y1={y - half} x2={x} y2={y + half} stroke={stroke} strokeOpacity={opacity} strokeWidth={1.5} strokeLinecap="round" />
      </React.Fragment>
    );
  });
}

/**
 * The rays and stars behind and round a rank's disc, drawn in an area twice the
 * disc's footprint centred on it. Decoration only.
 *
 * @param {{ look: { rays: { count: number, opacity: number } | null, sparkles: { count: number, gold: boolean } | null }, footprint: number }} props
 */
export function RankBackdrop({ look, footprint }) {
  if (!look.rays && !look.sparkles) return null;

  return (
    <Svg
      width={footprint * 2}
      height={footprint * 2}
      style={{ position: "absolute", left: -footprint / 2, top: -footprint / 2 }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {look.rays && <Rays rays={look.rays} footprint={footprint} />}
      {look.sparkles && <Sparkles sparkles={look.sparkles} footprint={footprint} />}
    </Svg>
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

const styles = StyleSheet.create({
  bloom: { position: "absolute" },
});
