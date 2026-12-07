import React, { useEffect, useRef } from "react";
import { View, Animated, Easing, StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import { useReducedMotion } from "../hooks/useReducedMotion";

// The soft bands of colour from the app icon's sky. Positions and sizes are fractions of
// the window, so nothing clips on a small phone and an iPad scales instead of clustering
// in a corner. The teal in the icon is where the green and blue bands overlap.
export const AURORA_BANDS = [
  { id: "purple",     color: "#574b90", x: 0.08, y: 0.20, width: 0.95, height: 0.16, tilt: -6,  peak: 0.45 },
  { id: "green",      color: "#54ab9b", x: 0.14, y: 0.36, width: 1.05, height: 0.19, tilt: -4,  peak: 0.55 },
  { id: "blue",       color: "#5b9eb5", x: 0.80, y: 0.24, width: 1.00, height: 0.20, tilt: -14, peak: 0.55 },
  { id: "periwinkle", color: "#5d6bb4", x: 0.98, y: 0.38, width: 0.80, height: 0.18, tilt: -10, peak: 0.45 },
];

const MID_STOP_SHARE = 0.55;

// A drifting aurora moves for about a minute and then rests, to spare the battery.
const DRIFT_FOR_MS = 60000;
const DEFAULT_DRIFT_MS = 9000;
const DRIFT_X_SHARE = 0.06;
const DRIFT_Y_SHARE = 0.04;
const DRIFT_SCALE = 1.08;

/**
 * @param {{ visibility?: number, width?: number, height?: number, bands?: Array<typeof AURORA_BANDS[number] & { driftMs?: number }>, drifting?: boolean }} props
 *   visibility is 0 to 1, how much of the aurora is up right now. width and height are the area
 *   to fill, the whole window by default.
 */
export default function AuroraBands({ visibility = 1, width, height, bands = AURORA_BANDS, drifting = false }) {
  const windowSize = useWindowDimensions();
  const areaWidth  = width ?? windowSize.width;
  const areaHeight = height ?? windowSize.height;
  const reduceMotion = useReducedMotion();
  const drifts = useRef(bands.map(() => new Animated.Value(0.5))).current;

  useEffect(() => {
    if (!drifting || reduceMotion) return undefined;

    const loops = bands.map((band, index) => {
      const halfway = (band.driftMs ?? DEFAULT_DRIFT_MS) / 2;
      const swing = (toValue, duration) =>
        Animated.timing(drifts[index], { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false });
      return Animated.loop(Animated.sequence([swing(1, halfway), swing(0, halfway * 2), swing(0.5, halfway)]));
    });
    loops.forEach(loop => loop.start());
    const rest = setTimeout(() => loops.forEach(loop => loop.stop()), DRIFT_FOR_MS);

    return () => {
      clearTimeout(rest);
      loops.forEach(loop => loop.stop());
    };
  }, [drifting, reduceMotion]);

  if (visibility <= 0) return null;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: visibility }]} testID="aurora-bands">
      {bands.map((band, index) => {
        const bandWidth  = band.width * areaWidth;
        const bandHeight = band.height * areaHeight;
        const towards = (from, to) => drifts[index].interpolate({ inputRange: [0, 1], outputRange: [from, to] });
        return (
          <Animated.View
            key={band.id}
            style={{
              position:  "absolute",
              left:      band.x * areaWidth - bandWidth / 2,
              top:       band.y * areaHeight - bandHeight / 2,
              width:     bandWidth,
              height:    bandHeight,
              transform: drifting
                ? [
                    { translateX: towards(-DRIFT_X_SHARE * areaWidth, DRIFT_X_SHARE * areaWidth) },
                    { translateY: towards(-DRIFT_Y_SHARE * areaHeight, DRIFT_Y_SHARE * areaHeight) },
                    { scale: towards(1, DRIFT_SCALE) },
                    { rotate: `${band.tilt}deg` },
                  ]
                : [{ rotate: `${band.tilt}deg` }],
            }}
          >
            <Svg style={StyleSheet.absoluteFill}>
              <Defs>
                <RadialGradient id={`aurora-${band.id}`} cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0"            stopColor={band.color} stopOpacity={band.peak} />
                  <Stop offset={MID_STOP_SHARE} stopColor={band.color} stopOpacity={band.peak * MID_STOP_SHARE} />
                  <Stop offset="1"            stopColor={band.color} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill={`url(#aurora-${band.id})`} />
            </Svg>
          </Animated.View>
        );
      })}
    </View>
  );
}
