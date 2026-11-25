import React from "react";
import { View, StyleSheet, useWindowDimensions } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { COLORS } from "../constants/colors";
import { RADIUS } from "../constants/layout";
import { tintOnto } from "../utils/tintOnto";

const CARD_TINT = 0.08;

/**
 * The card colour: the app's surface with 8 percent of the person's theme accent mixed in. It
 * is opaque on purpose, so nothing behind a pop-up can ever lower the contrast of its text.
 *
 * @param {string} [accentColor]
 */
export function popupCardColor(accentColor) {
  return tintOnto(COLORS.surface, accentColor ?? COLORS.accent, CARD_TINT);
}

/**
 * The one surface every pop-up shares: the celebration card at its quietest, left aligned.
 * `gutter` is the space kept free on each side of a narrow phone, `maxWidth` the widest it grows.
 *
 * @param {import("react-native").ViewProps & { gutter?: number, maxWidth?: number, padding?: number, gap?: number, children?: React.ReactNode }} props
 */
export default function PopupCard({ gutter = 24, maxWidth = 360, padding = 24, gap = 12, style, children, ...rest }) {
  const { accentColor } = useTheme() || {};
  const { width: windowWidth } = useWindowDimensions();

  return (
    <View
      {...rest}
      style={[
        styles.card,
        { backgroundColor: popupCardColor(accentColor), width: Math.min(windowWidth - gutter * 2, maxWidth), padding, gap },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf:    "center",
    borderWidth:  1,
    borderColor:  "rgba(255,255,255,0.12)",
    borderRadius: RADIUS.large,
    overflow:     "hidden",
  },
});
