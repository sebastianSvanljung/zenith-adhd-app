import React, { useEffect, useRef } from "react";
import { View, Animated, Easing, StyleSheet } from "react-native";
import { FONTS } from "../constants/fonts";
import { COLORS } from "../constants/colors";

const RISE_DISTANCE = 8;
const LETTER_MS     = 220;
const CONVERGE_FROM = 10;

// -1 for a letter left of the middle of the word, +1 for one right of it, so they
// come in from opposite sides; the middle letter stays put.
function sideOf(index, length) {
  const middle = (length - 1) / 2;
  return Math.sign(index - middle) * Math.min(1, Math.abs(index - middle) / 2 + 0.5);
}

/**
 * A word whose letters rise into place one after another, for the moment a rank
 * name is the news. A screen reader reads the whole word once and skips the
 * separate letters. With `instant`, the word is simply there. `riseDistance` makes
 * the rise longer, and `converge` brings each letter in from the side, further out the
 * further it is from the middle of the word, instead of rising.
 *
 * @param {{ text: string, fontSize: number, color?: string, startAfterMs: number, staggerMs?: number, instant?: boolean, riseDistance?: number, converge?: boolean }} props
 */
export default function LetterRise({ text, fontSize, color = COLORS.white, startAfterMs, staggerMs = 32, instant = false, riseDistance = RISE_DISTANCE, converge = false }) {
  const letters  = Array.from(text);
  const progress = useRef(letters.map(() => new Animated.Value(instant ? 1 : 0))).current;

  useEffect(() => {
    if (instant) return undefined;

    const rises = Animated.parallel(letters.map((_, index) => Animated.timing(progress[index], {
      toValue: 1, delay: startAfterMs + index * staggerMs, duration: LETTER_MS,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    })));
    rises.start();
    return () => rises.stop();
  }, []);

  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel={text}>
      {letters.map((letter, index) => (
        <Animated.Text
          key={index}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          maxFontSizeMultiplier={1.2}
          style={[styles.letter, {
            fontSize, color,
            opacity:   progress[index],
            transform: converge
              ? [{ translateX: progress[index].interpolate({ inputRange: [0, 1], outputRange: [sideOf(index, letters.length) * CONVERGE_FROM, 0] }) }]
              : [{ translateY: progress[index].interpolate({ inputRange: [0, 1], outputRange: [riseDistance, 0] }) }],
          }]}
        >
          {letter}
        </Animated.Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row:    { flexDirection: "row", justifyContent: "center" },
  letter: { fontFamily: FONTS.black },
});
