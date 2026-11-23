import React, { useEffect, useRef } from "react";
import { View, Animated, Easing, StyleSheet } from "react-native";
import { FONTS } from "../constants/fonts";
import { COLORS } from "../constants/colors";

const RISE_DISTANCE = 8;
const WORD_MS       = 220;

/**
 * A title whose words rise into place one after another. Words wrap onto a new
 * line when the title is too wide, which letter by letter cannot. A screen reader
 * reads the whole title once. With `instant`, the title is simply there.
 *
 * @param {{ text: string, fontSize: number, color?: string, startAfterMs: number, staggerMs?: number, instant?: boolean }} props
 */
export default function WordRise({ text, fontSize, color = COLORS.white, startAfterMs, staggerMs = 70, instant = false }) {
  const words    = text.split(" ");
  const progress = useRef(words.map(() => new Animated.Value(instant ? 1 : 0))).current;

  useEffect(() => {
    if (instant) return undefined;

    const rises = Animated.parallel(words.map((_, index) => Animated.timing(progress[index], {
      toValue: 1, delay: startAfterMs + index * staggerMs, duration: WORD_MS,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    })));
    rises.start();
    return () => rises.stop();
  }, []);

  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel={text}>
      {words.map((word, index) => (
        <Animated.Text
          key={index}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          maxFontSizeMultiplier={1.2}
          style={[styles.word, {
            fontSize, color,
            opacity:   progress[index],
            transform: [{ translateY: progress[index].interpolate({ inputRange: [0, 1], outputRange: [RISE_DISTANCE, 0] }) }],
          }]}
        >
          {index < words.length - 1 ? `${word} ` : word}
        </Animated.Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row:  { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  word: { fontFamily: FONTS.black, textAlign: "center" },
});
