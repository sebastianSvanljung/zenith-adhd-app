import React, { useEffect, useRef } from "react";
import { View, Text, Animated, StyleSheet } from "react-native";
import { FONTS } from "../constants/fonts";
import { useReducedMotion } from "../hooks/useReducedMotion";

const SLIDE_DISTANCE = 14;
const OLD_OUT_MS     = 160;
const NEW_IN_MS      = 200;
const NEW_IN_LAG_MS  = 40;
// A monospace digit is about this wide, in em. The box holds three, so 9 to 10 and
// 99 to 100 never move the numbers around them.
const DIGIT_WIDTH_EM = 0.62;
const BOX_DIGITS     = 3;
// Tall enough that the new number's overshoot is not clipped at the top and bottom.
const BOX_HEIGHT_EM  = 1.3;
const OVERSHOOT_SCALE = 1.08;

/**
 * A number that changes by rolling: the old value slides up and fades while the
 * new one rises into its place. A level-up is a change, and this is that change.
 * `startAfterMs` is when the roll begins. Under Reduce Motion the new value is
 * simply there.
 *
 * @param {{ from: number | string, to: number | string, fontSize: number, color: string, startAfterMs?: number, instant?: boolean }} props
 */
export default function NumberRoll({ from, to, fontSize, color, startAfterMs = 0, instant = false }) {
  const ownReduceMotion = useReducedMotion();
  const reduceMotion    = instant || ownReduceMotion;
  const oldProgress  = useRef(new Animated.Value(0)).current;
  const newProgress  = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      oldProgress.setValue(1);
      newProgress.setValue(1);
      return undefined;
    }

    oldProgress.setValue(0);
    newProgress.setValue(0);
    const roll = Animated.parallel([
      Animated.timing(oldProgress, { toValue: 1, duration: OLD_OUT_MS, delay: startAfterMs, useNativeDriver: true }),
      Animated.timing(newProgress, { toValue: 1, duration: NEW_IN_MS, delay: startAfterMs + NEW_IN_LAG_MS, useNativeDriver: true }),
    ]);
    roll.start();
    return () => roll.stop();
  }, [reduceMotion, startAfterMs, oldProgress, newProgress]);

  const textStyle = [styles.text, { fontSize, color, lineHeight: fontSize * BOX_HEIGHT_EM }];

  return (
    <View
      style={{ width: fontSize * DIGIT_WIDTH_EM * BOX_DIGITS, height: fontSize * BOX_HEIGHT_EM, overflow: "hidden" }}
      accessible
      accessibilityLabel={String(to)}
    >
      <Animated.Text
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        maxFontSizeMultiplier={1}
        style={[textStyle, StyleSheet.absoluteFill, {
          opacity:   oldProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ translateY: oldProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -SLIDE_DISTANCE] }) }],
        }]}
      >
        {from}
      </Animated.Text>
      <Animated.Text
        maxFontSizeMultiplier={1}
        style={[textStyle, StyleSheet.absoluteFill, {
          opacity:   newProgress,
          transform: [
            { translateY: newProgress.interpolate({ inputRange: [0, 1], outputRange: [SLIDE_DISTANCE, 0] }) },
            { scale: newProgress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.9, OVERSHOOT_SCALE, 1] }) },
          ],
        }]}
      >
        {to}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  text: {
    textAlign:         "center",
    fontFamily:        FONTS.monoBold,
    includeFontPadding: false,
  },
});
