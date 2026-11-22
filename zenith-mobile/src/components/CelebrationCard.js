import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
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

function CornerMarks() {
  return (
    <>
      <View style={[styles.corner, { top: CORNER_INSET,    left: CORNER_INSET,   borderTopWidth: 1.5,    borderLeftWidth: 1.5 }]} />
      <View style={[styles.corner, { top: CORNER_INSET,    right: CORNER_INSET,  borderTopWidth: 1.5,    borderRightWidth: 1.5 }]} />
      <View style={[styles.corner, { bottom: CORNER_INSET, left: CORNER_INSET,   borderBottomWidth: 1.5, borderLeftWidth: 1.5 }]} />
      <View style={[styles.corner, { bottom: CORNER_INSET, right: CORNER_INSET,  borderBottomWidth: 1.5, borderRightWidth: 1.5 }]} />
    </>
  );
}

/**
 * The one solid card every celebration sits on: the app surface with a little of
 * the celebration's colour mixed in. It is opaque and has no inner block, so a
 * screenshot of it (for sharing) looks the same as it does on screen.
 * `tint` is how much colour (0 to 1), `frame` one of FRAMES, `topWash` adds a
 * soft wash of the colour over the top of the card, and `topPadding` makes room
 * above the disc for rays and stars that reach past it.
 *
 * @param {{ color: string, maxWidth?: number, tint?: number, frame?: string, topWash?: boolean, topPadding?: number, children: React.ReactNode }} props
 */
export function CelebrationCard({ color, maxWidth = 320, tint = DEFAULT_TINT, frame = "single", topWash = false, topPadding = DEFAULT_PADDING, children }) {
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
        <View style={styles.washClip} pointerEvents="none">
          <LinearGradient colors={[`${color}47`, `${color}00`]} style={styles.wash} />
        </View>
      )}
      {style.inner && <View style={styles.innerLine} pointerEvents="none" />}
      {style.corners && <CornerMarks />}
      {children}
    </View>
  );
}

/**
 * The single solid button at the bottom of a celebration card.
 *
 * @param {{ label: string, color: string, onPress: () => void }} props
 */
export function CelebrationButton({ label, color, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.button, { backgroundColor: color }]}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={label}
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
