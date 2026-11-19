import React, { useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useReducedMotion } from "../hooks/useReducedMotion";

const FLIP_MS     = 420;
const PERSPECTIVE = 900;
const CORNER_ICON = "rgba(255,255,255,0.8)";

/**
 * A card that turns over on tap to show its back, and back again on the next tap.
 * The front decides the card's size; the back is laid over it at the same size, so
 * flipping never moves what is around the card. Both faces carry `faceStyle`, since a
 * face is what has the background and border. The corner icon on each face (an info mark
 * on the front, a close mark on the back) is what tells people the card turns over.
 *
 * @param {{
 *   front: React.ReactNode,
 *   back: React.ReactNode,
 *   faceStyle?: import("react-native").StyleProp<import("react-native").ViewStyle>,
 *   backFaceStyle?: import("react-native").StyleProp<import("react-native").ViewStyle>,
 *   style?: import("react-native").StyleProp<import("react-native").ViewStyle>,
 *   accessibilityLabel: string,
 *   accessibilityHint?: string,
 *   onFlip?: () => void,
 * }} props
 */
export default function FlipCard({
  front, back, faceStyle, backFaceStyle, style, accessibilityLabel, onFlip,
  accessibilityHint = "Double tap to turn the card over",
}) {
  const reduceMotion = useReducedMotion();
  const [showingBack, setShowingBack] = useState(false);
  const turn = useRef(new Animated.Value(0)).current;

  const flip = () => {
    const next = !showingBack;
    setShowingBack(next);
    Haptics.selectionAsync();
    onFlip?.();

    turn.stopAnimation();
    if (reduceMotion) {
      turn.setValue(next ? 1 : 0);
      return;
    }
    Animated.timing(turn, {
      toValue:         next ? 1 : 0,
      duration:        FLIP_MS,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const frontTurn = turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });
  const backTurn  = turn.interpolate({ inputRange: [0, 1], outputRange: ["180deg", "360deg"] });

  return (
    <Pressable
      style={style}
      onPress={flip}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ expanded: showingBack }}
    >
      <Animated.View
        style={[faceStyle, styles.front, { transform: [{ perspective: PERSPECTIVE }, { rotateY: frontTurn }] }]}
      >
        {front}
        <View style={styles.corner} pointerEvents="none">
          <Ionicons name="information-circle-outline" size={18} color={CORNER_ICON} />
        </View>
      </Animated.View>
      <Animated.View
        style={[faceStyle, backFaceStyle, styles.back, { transform: [{ perspective: PERSPECTIVE }, { rotateY: backTurn }] }]}
      >
        {back}
        <View style={styles.corner} pointerEvents="none">
          <Ionicons name="close-circle-outline" size={18} color={CORNER_ICON} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  corner: {
    position: "absolute",
    top:      10,
    right:    10,
  },
  front: {
    flexGrow:           1,
    backfaceVisibility: "hidden",
  },
  back: {
    position:           "absolute",
    top:                0,
    right:              0,
    bottom:             0,
    left:               0,
    backfaceVisibility: "hidden",
  },
});
