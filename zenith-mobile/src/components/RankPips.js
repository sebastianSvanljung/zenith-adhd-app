import React from "react";
import { View, Animated, StyleSheet } from "react-native";
import { COLORS } from "../constants/colors";
import { RANK_COUNT } from "../utils/ranks";
import { tintOnto } from "../utils/tintOnto";

const PIP_SIZE      = 6;
const CURRENT_SIZE  = 8;
const PIP_GAP       = 6;
const UNLIT_COLOR   = "rgba(255,255,255,0.5)";

/**
 * Twelve small dots, one per rank, lit up to the rank just reached. `pop` (0 to 1)
 * makes the newest one grow and light up, for the moment a rank is reached;
 * leave it out and the row is simply still. It is decoration, so a screen reader
 * skips it and the card's text says "New rank, 2 of 12" instead.
 *
 * `total` is how many dots there are: 12 for the ranks, 5 for the streak milestones.
 *
 * @param {{ ordinal: number, color: string, total?: number, goldRing?: boolean, pop?: Animated.Value | null }} props
 */
export default function RankPips({ ordinal, color, total = RANK_COUNT, goldRing = false, pop = null }) {
  const litColor = tintOnto(color, COLORS.white, 0.25);

  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: total }).map((_, index) => {
        const isCurrent = index === ordinal - 1;
        const isLit     = index < ordinal;

        if (!isCurrent) {
          return <View key={index} style={[styles.pip, { backgroundColor: isLit ? litColor : UNLIT_COLOR }]} />;
        }

        const ringColor = goldRing ? COLORS.gold : COLORS.white;
        const scale     = pop ? pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 1.5, 1] }) : 1;

        return (
          <Animated.View key={index} style={[styles.current, { borderColor: ringColor, transform: [{ scale }] }]}>
            <View style={[StyleSheet.absoluteFill, styles.currentFill, { backgroundColor: pop ? UNLIT_COLOR : litColor }]} />
            {pop && <Animated.View style={[StyleSheet.absoluteFill, styles.currentFill, { backgroundColor: litColor, opacity: pop }]} />}
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection:  "row",
    alignItems:     "center",
    justifyContent: "center",
    gap:            PIP_GAP,
    height:         CURRENT_SIZE + 2,
  },
  pip: {
    width:        PIP_SIZE,
    height:       PIP_SIZE,
    borderRadius: PIP_SIZE / 2,
  },
  current: {
    width:        CURRENT_SIZE + 2,
    height:       CURRENT_SIZE + 2,
    borderRadius: (CURRENT_SIZE + 2) / 2,
    borderWidth:  1,
  },
  currentFill: {
    borderRadius: CURRENT_SIZE / 2,
  },
});
