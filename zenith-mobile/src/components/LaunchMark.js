import React from "react";
import { View, Animated, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";
import { COLORS, LAUNCH_T_GRAY } from "../constants/colors";

// The T of the app icon, measured from the icon image (bar 560 by 170, stem 170 wide, all ends
// round) as one path, so it can be drawn in any colour. A font glyph would differ from the icon
// and could not be used before the fonts have loaded.
const T_PATH = "M85 0H475A85 85 0 0 1 475 170H365V415A85 85 0 0 1 195 415V170H85A85 85 0 0 1 85 0Z";

export const LAUNCH_MARK_WIDTH  = 120;
export const LAUNCH_MARK_HEIGHT = 107;

/** The T on its own, still, at any width. @param {{ color: string, width?: number }} props */
export function TShape({ color, width = LAUNCH_MARK_WIDTH }) {
  const height = Math.round(width * LAUNCH_MARK_HEIGHT / LAUNCH_MARK_WIDTH);
  return (
    <Svg width={width} height={height} viewBox="0 0 560 500">
      <Path d={T_PATH} fill={color} />
    </Svg>
  );
}

/**
 * The T, filling from the bottom up. `fill` runs from 0 (empty) to 1 (full). At launch it is
 * gray filling with white; the purchase card fills it with the plan's colour.
 *
 * The filled copy sits in a window that clips it. The window slides up from below while the copy
 * inside slides down by the same amount, so the letter stays still and only the waterline rises.
 * Both are transforms, which run on the native thread; animating a height could not.
 *
 * @param {{ fill: Animated.Value, baseColor?: string, fillColor?: string }} props
 */
export default function LaunchMark({ fill, baseColor = LAUNCH_T_GRAY, fillColor = COLORS.white }) {
  const windowShift = fill.interpolate({ inputRange: [0, 1], outputRange: [LAUNCH_MARK_HEIGHT, 0] });
  const copyShift   = fill.interpolate({ inputRange: [0, 1], outputRange: [-LAUNCH_MARK_HEIGHT, 0] });

  return (
    <View style={styles.box} pointerEvents="none">
      <TShape color={baseColor} />
      <Animated.View testID="launch-fill-window" style={[StyleSheet.absoluteFill, styles.window, { transform: [{ translateY: windowShift }] }]}>
        <Animated.View testID="launch-fill-copy" style={{ transform: [{ translateY: copyShift }] }}>
          <TShape color={fillColor} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box:    { width: LAUNCH_MARK_WIDTH, height: LAUNCH_MARK_HEIGHT },
  window: { overflow: "hidden" },
});
