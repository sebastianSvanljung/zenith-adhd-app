import React from "react";
import { View, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

const SCRIM_CENTER = "rgba(0,0,0,0.62)";
const SCRIM_EDGE   = "rgba(0,0,0,0)";

export default function SoftScrim({ style, children }) {
  return (
    <View style={style}>
      <LinearGradient
        colors={[SCRIM_EDGE, SCRIM_CENTER, SCRIM_CENTER, SCRIM_EDGE]}
        locations={[0, 0.28, 0.72, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}
