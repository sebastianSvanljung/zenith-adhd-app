import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../constants/colors";

const MARGIN_KEYS = [
  "margin", "marginTop", "marginBottom", "marginLeft", "marginRight",
  "marginHorizontal", "marginVertical",
];

// A small section label with a vector icon in front of it. Each screen keeps its
// own label text style; the icon is sized from it and takes its color. Any margin
// in that style is moved onto the whole row, so the icon and the words stay level.
export default function IconLabel({ icon, textStyle, iconColor = null, children }) {
  const flat = StyleSheet.flatten(textStyle) ?? {};

  const rowStyle  = {};
  const textStyles = {};
  for (const [key, value] of Object.entries(flat)) {
    if (MARGIN_KEYS.includes(key)) rowStyle[key] = value;
    else textStyles[key] = value;
  }

  return (
    <View style={[styles.row, rowStyle]}>
      <Ionicons name={icon} size={(flat.fontSize ?? 11) + 3} color={iconColor ?? flat.color ?? COLORS.textMuted} />
      <Text style={textStyles}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
});
