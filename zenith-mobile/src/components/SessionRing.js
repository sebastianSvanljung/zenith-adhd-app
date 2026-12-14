import React from "react";
import { View, StyleSheet } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { RING_AURORA, RING_AURORA_SCRIM, RING_DISC, RING_TRACK } from "../constants/sessionLook";

/**
 * The session's time as a ring that starts full and drains. `fraction` is the share of the
 * session left, from 0 to 1. The aurora lights the inside while apps are closed.
 */
export default function SessionRing({ size, fraction, color, strokeWidth, appsClosed, children }) {
  const center        = size / 2;
  const radius        = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="sessionAurora" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={RING_AURORA[0]} />
            <Stop offset="1" stopColor={RING_AURORA[1]} />
          </LinearGradient>
        </Defs>
        {appsClosed && <Circle cx={center} cy={center} r={radius} fill="url(#sessionAurora)" />}
        <Circle cx={center} cy={center} r={radius} fill={appsClosed ? RING_AURORA_SCRIM : RING_DISC} />
        <Circle cx={center} cy={center} r={radius} fill="none" stroke={RING_TRACK} strokeWidth={strokeWidth} />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={[circumference * fraction, circumference]}
          rotation={-90}
          origin={`${center}, ${center}`}
        />
      </Svg>
      <View style={styles.middle}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 2 },
});
