import React, { useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { useSocial } from "../context/SocialContext";
import { useTheme } from "../context/ThemeContext";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { HOME_SURFACE } from "../constants/layout";
import { useHomeCardStyle } from "../hooks/useHomeCardStyle";

// The Dashboard's way in to the social side of the app (Friends, Leaderboard, Focus
// Together), which otherwise lives two taps deep behind the More tab. Deliberately
// quiet — one row, no animation, nothing red — so it never competes with the session
// or the daily challenge above it. What it says is decided in utils/socialCard.js.
export default function SocialEntryCard() {
  const navigation = /** @type {import("@react-navigation/native").NavigationProp<import("@react-navigation/native").ParamListBase>} */ (useNavigation());
  const { card, refresh, dismissInvite } = useSocial() || {};
  const { accentColor } = useTheme() || {};
  const accent = accentColor || COLORS.accent;
  const cardStyle = useHomeCardStyle();

  useFocusEffect(useCallback(() => { refresh?.(); }, [refresh]));

  if (!card) return null;

  // initial: false keeps the More list underneath, so Back goes somewhere sensible
  // instead of straight out of the More tab.
  const open = () => navigation.navigate("More", { screen: card.target, initial: false });

  return (
    <TouchableOpacity
      style={[styles.card, cardStyle]}
      onPress={open}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`${card.rankText ? card.rankText + " " : ""}${card.title}. ${card.subtitle}`}
    >
      <View style={styles.iconSeat}>
        <Ionicons name={card.icon} size={22} color={accent} />
        {card.dot && <View style={[styles.dot, { backgroundColor: accent }]} />}
      </View>

      <View style={styles.text}>
        <View style={styles.titleRow}>
          {card.rankText && <Text style={styles.rank}>{card.rankText}</Text>}
          <Text style={styles.title} numberOfLines={1}>{card.title}</Text>
        </View>
        <Text style={styles.subtitle} numberOfLines={1}>{card.subtitle}</Text>
      </View>

      {card.dismissible && (
        <TouchableOpacity
          onPress={dismissInvite}
          hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Hide this suggestion"
        >
          <Text style={styles.notNow}>Not now</Text>
        </TouchableOpacity>
      )}

      <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.55)" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               12,
    minHeight:         64,
    paddingHorizontal: 14,
    paddingVertical:   12,
    borderWidth:       1,
  },
  iconSeat: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: HOME_SURFACE.seat },
  text:     { flex: 1, gap: 2 },
  titleRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  rank:     { color: COLORS.white, fontSize: 18, fontFamily: FONTS.monoBold },
  title:    { flexShrink: 1, color: COLORS.text, fontSize: 14, fontFamily: FONTS.semiBold },
  subtitle: { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.regular },
  dot:      { position: "absolute", top: -2, right: -2, width: 8, height: 8, borderRadius: 4 },
  notNow:   { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.semiBold },
});
