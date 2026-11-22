import React, { useEffect, useRef } from "react";
import { View, Animated, Easing, StyleSheet } from "react-native";
import { FONTS } from "../constants/fonts";
import { COLORS } from "../constants/colors";

const RISE_DISTANCE = 8;
const LETTER_MS     = 220;

/**
 * A word whose letters rise into place one after another, for the moment a rank
 * name is the news. A screen reader reads the whole word once and skips the
 * separate letters. With `instant`, the word is simply there.
 *
 * @param {{ text: string, fontSize: number, color?: string, startAfterMs: number, staggerMs?: number, instant?: boolean }} props
 */
export default function LetterRise({ text, fontSize, color = COLORS.white, startAfterMs, staggerMs = 32, instant = false }) {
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
            transform: [{ translateY: progress[index].interpolate({ inputRange: [0, 1], outputRange: [RISE_DISTANCE, 0] }) }],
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
