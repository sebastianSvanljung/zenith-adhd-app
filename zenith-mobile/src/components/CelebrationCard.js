import React from "react";
import { View, Text, TouchableOpacity, Animated, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS } from "../constants/layout";
import { tintOnto } from "../utils/tintOnto";

const DEFAULT_TINT    = 0.12;
const DEFAULT_PADDING = 28;
const CORNER_INSET = 10;
const CORNER_SIZE  = 10;

// The card's border for each frame. "double" and "double-corners" add a thin line
// just inside it; "double-corners" also puts a gold corner mark at each corner.
const FRAMES = {
  single:           { width: 1,   opacity: 0.12 },
  bright:           { width: 1,   opacity: 0.20 },
  strong:           { width: 1.5, opacity: 0.30 },
  double:           { width: 1.5, opacity: 0.30, inner: true },
  "double-corners": { width: 1.5, opacity: 0.30, inner: true, corners: true },
};

// A scale that starts at `from` when the reveal is 0 and settles at 1 when it is 1.
function shrinkWith(reveal, from) {
  return Animated.add(from, Animated.multiply(reveal, 1 - from));
}

// Each mark can have its own `reveals` value (0 to 1) so the four can come in one
// after another; without it they are simply there.
function CornerMarks({ reveals }) {
  const corners = [
    { top: CORNER_INSET,    left: CORNER_INSET,   borderTopWidth: 1.5,    borderLeftWidth: 1.5 },
    { top: CORNER_INSET,    right: CORNER_INSET,  borderTopWidth: 1.5,    borderRightWidth: 1.5 },
    { bottom: CORNER_INSET, left: CORNER_INSET,   borderBottomWidth: 1.5, borderLeftWidth: 1.5 },
    { bottom: CORNER_INSET, right: CORNER_INSET,  borderBottomWidth: 1.5, borderRightWidth: 1.5 },
  ];

  return corners.map((placement, index) => {
    const reveal = reveals?.[index];
    const motion = reveal ? { opacity: reveal, transform: [{ scale: shrinkWith(reveal, 1.2) }] } : null;
    return <Animated.View key={index} style={[styles.corner, placement, motion]} />;
  });
}

/**
 * The one solid card every celebration sits on: the app surface with a little of
 * the celebration's colour mixed in. It is opaque and has no inner block, so a
 * screenshot of it (for sharing) looks the same as it does on screen.
 * `tint` is how much colour (0 to 1), `frame` one of FRAMES, `topWash` adds a
 * soft wash of the colour over the top of the card, and `topPadding` makes room
 * above the disc for rays and stars that reach past it.
 *
 * `topWashReveal`, `innerLineReveal` and `cornerReveals` (one per corner) are optional
 * values running 0 to 1, for pieces that fade in on cue instead of being there.
 *
 * @param {{
 *   color: string, maxWidth?: number, tint?: number, frame?: string, topWash?: boolean, topPadding?: number,
 *   topWashReveal?: Animated.AnimatedInterpolation<number> | Animated.Value | null,
 *   innerLineReveal?: Animated.AnimatedInterpolation<number> | Animated.Value | null,
 *   cornerReveals?: (Animated.AnimatedInterpolation<number> | Animated.Value)[] | null,
 *   children: React.ReactNode,
 * }} props
 */
export function CelebrationCard({
  color, maxWidth = 320, tint = DEFAULT_TINT, frame = "single", topWash = false, topPadding = DEFAULT_PADDING,
  topWashReveal = null, innerLineReveal = null, cornerReveals = null, children,
}) {
  const style = FRAMES[frame] ?? FRAMES.single;

  return (
    <View
      collapsable={false}
      style={[styles.card, {
        maxWidth,
        paddingTop:      topPadding,
        backgroundColor: tintOnto(COLORS.surface, color, tint),
        borderWidth:     style.width,
        borderColor:     `rgba(255,255,255,${style.opacity})`,
      }]}
    >
      {topWash && (
        <Animated.View style={[styles.washClip, topWashReveal && { opacity: topWashReveal }]} pointerEvents="none">
          <LinearGradient colors={[`${color}47`, `${color}00`]} style={styles.wash} />
        </Animated.View>
      )}
      {style.inner && (
        <Animated.View
          pointerEvents="none"
          style={[styles.innerLine, innerLineReveal && {
            opacity:   innerLineReveal,
            transform: [{ scale: shrinkWith(innerLineReveal, 1.04) }],
          }]}
        />
      )}
      {style.corners && <CornerMarks reveals={cornerReveals} />}
      {children}
    </View>
  );
}

/**
 * The single solid button at the bottom of a celebration card.
 *
 * @param {{ label: string, color: string, onPress: () => void, hint?: string }} props
 */
export function CelebrationButton({ label, color, onPress, hint = undefined }) {
  return (
    <TouchableOpacity
      style={[styles.button, { backgroundColor: color }]}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
    >
      <Text style={styles.buttonText} maxFontSizeMultiplier={1.2}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width:        "100%",
    alignItems:   "center",
    gap:          8,
    padding:      28,
    borderRadius: RADIUS.large,
  },
  washClip: {
    position:             "absolute",
    top:                  0,
    left:                 0,
    right:                0,
    height:               "45%",
    borderTopLeftRadius:  RADIUS.large,
    borderTopRightRadius: RADIUS.large,
    overflow:             "hidden",
  },
  wash:      { flex: 1 },
  corner: {
    position:    "absolute",
    width:       CORNER_SIZE,
    height:      CORNER_SIZE,
    borderColor: COLORS.gold,
  },
  innerLine: {
    position:     "absolute",
    top:          4,
    left:         4,
    right:        4,
    bottom:       4,
    borderRadius: 12,
    borderWidth:  1,
    borderColor:  "rgba(255,255,255,0.20)",
  },
  button: {
    width:          "100%",
    height:         52,
    marginTop:      8,
    borderRadius:   RADIUS.medium,
    alignItems:     "center",
    justifyContent: "center",
  },
  buttonText: {
    color:      COLORS.onAccent,
    fontSize:   15,
    fontFamily: FONTS.black,
  },
});
