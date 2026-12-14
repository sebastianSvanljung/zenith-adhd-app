import React from "react";
import { View, Text, StyleSheet } from "react-native";
import AchievementMedallion from "./AchievementMedallion";
import { useTheme } from "../context/ThemeContext";
import { colorFor } from "../constants/achievementLook";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";

const MEDAL_SIZE = 64;

/**
 * The achievements a session unlocked, drawn as they appear on the Awards screen.
 *
 * @param {{ awards: { key: string, title: string, category: string, lootRarity?: string }[] }} props
 */
export default function UnlockedMedals({ awards }) {
  const { accentColor = COLORS.accent } = useTheme() || {};

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>UNLOCKED</Text>
      <View style={styles.row}>
        {awards.map(award => (
          <View key={award.key} style={styles.award} accessible accessibilityLabel={`Achievement unlocked, ${award.title}`}>
            <AchievementMedallion
              achievementKey={award.key}
              category={award.category}
              rarity={award.lootRarity}
              state="lit"
              accentColor={colorFor(award.key, accentColor)}
              size={MEDAL_SIZE}
            />
            <Text style={styles.name} numberOfLines={2} maxFontSizeMultiplier={1.2}>{award.title}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:    { flex: 1, gap: 6 },
  heading: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1.6, color: COLORS.textSoft },
  row:     { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 16 },
  award:   { width: 84, alignItems: "center", gap: 2 },
  name:    { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.text, textAlign: "center" },
});
