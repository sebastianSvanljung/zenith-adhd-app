import React from "react";
import { View, StyleSheet } from "react-native";
import Svg, { Defs, RadialGradient, Stop, Rect } from "react-native-svg";

const GLOW_STRENGTH = 0.62;
const FULL_STRENGTH_UNTIL = 0.7;

export default function SoftGlow({ children, horizontalPadding = 64, verticalPadding = 18 }) {
  return (
    <View style={[styles.holder, { paddingHorizontal: horizontalPadding, paddingVertical: verticalPadding }]}>
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="softGlow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#000000" stopOpacity={GLOW_STRENGTH} />
            <Stop offset={FULL_STRENGTH_UNTIL} stopColor="#000000" stopOpacity={GLOW_STRENGTH} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#softGlow)" />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  holder: { alignSelf: "center" },
});
