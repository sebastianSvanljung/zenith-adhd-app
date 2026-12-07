import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";

/** @param {{ title?: string, detail?: string, children: React.ReactNode }} props */
export default function SectionCard({ title, detail, children }) {
  return (
    <View style={styles.card}>
      {title ? (
        <View style={styles.heading}>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // The darkest card surface: grey text and the skill bars stay readable on the brightest sky.
  card: {
    backgroundColor: SURFACE.ceremony,
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.08)",
    borderRadius:    RADIUS.large,
    padding:         18,
    gap:             14,
  },
  heading: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 12 },
  title:   { color: COLORS.white, fontSize: 15, fontFamily: FONTS.bold },
  detail:  { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular },
});
