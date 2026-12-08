import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";

export const LEGAL_LINKS = [
  { label: "Terms of Use",   screen: "Terms" },
  { label: "Privacy Policy", screen: "Privacy" },
  { label: "Refund Policy",  screen: "Refund" },
];

/** @param {{ navigation: { navigate: (screen: string) => void } }} props */
export default function LegalLinks({ navigation }) {
  return (
    <View style={styles.row}>
      {LEGAL_LINKS.map((legalLink, linkIndex) => (
        <React.Fragment key={legalLink.screen}>
          {linkIndex > 0 && <Text style={styles.separator}>·</Text>}
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              navigation.navigate(legalLink.screen);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={legalLink.label}
          >
            <Text style={styles.link}>{legalLink.label}</Text>
          </TouchableOpacity>
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row:       { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 8 },
  link:      { color: COLORS.white, fontSize: 12, fontFamily: FONTS.semiBold, textDecorationLine: "underline" },
  separator: { color: COLORS.textMuted, fontSize: 12 },
});
