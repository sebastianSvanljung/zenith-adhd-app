import React from "react";
import { View, StyleSheet, useWindowDimensions } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { RADIUS } from "../constants/layout";
import { popupCardColor } from "../utils/popupCardColor";

export { popupCardColor };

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
