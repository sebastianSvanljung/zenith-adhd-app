import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { CEREMONY_TIMING } from "../constants/rewardCeremony";

// The skill's colour rising from the bottom of the screen when a session ends.
// It sits over the live sky instead of blacking it out, which is the whole
// difference between "the session is over" and "the session is over, well done".
//
// The gradient itself never changes; only its opacity animates, from barely
// there up to `peak`. Opacity is animated on the native thread, so the rise
// stays smooth even while the rest of the screen is busy mounting.
//
// `peak` comes from the session's weight tier: a long session gets a brighter
// wash, not a different effect.
export default function RewardWash({ color, peak }) {
  const reduceMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(reduceMotion ? peak : CEREMONY_TIMING.washStartAt)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(peak);
      return;
    }
    Animated.timing(opacity, {
      toValue:         peak,
      duration:        CEREMONY_TIMING.washRiseMs,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    return () => opacity.stopAnimation();
  }, [reduceMotion, peak]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      {/* Clear for the top 40% so the sky stays clean behind the title, then the
          colour builds towards the bottom edge. Skill colours are 6-digit hex, so
          "00" on the end is the same colour at zero alpha. */}
      <LinearGradient
        colors={[`${color}00`, `${color}00`, color]}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}
