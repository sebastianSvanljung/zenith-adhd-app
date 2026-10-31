import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";

// Matches the streak flame's own color everywhere else it appears (StatHUD,
// the Dashboard context hint) — this app has never put that color into the
// shared COLORS palette, so this follows the existing precedent rather than
// inventing a second one.
const STREAK_COLOR = "#fb923c";

export default function NotificationToast({ notifications }) {
  const { accentColor } = useTheme() || {};
  const TYPE_COLORS = {
    success:     COLORS.green,
    error:       COLORS.red,
    info:        accentColor || COLORS.accent,
    loot:        "#fbbf24",
    level_up:    "#a78bfa",
    streak_lost: STREAK_COLOR,
  };

  if (!notifications?.length) return null;
  return (
    <View style={styles.root} pointerEvents="none">
      {notifications.map(notification => (
        <View key={notification.id} style={[styles.toast, { borderLeftColor: TYPE_COLORS[notification.type?.toLowerCase()] || COLORS.accent }]}>
          {notification.type === "streak_lost" && (
            <View style={styles.streakLostHeader}>
              <Ionicons name="flame-outline" size={14} color={STREAK_COLOR} />
              <Text style={styles.streakLostCaption}>STREAK ENDED</Text>
            </View>
          )}
          <Text style={styles.msg}>{notification.message}</Text>
          {notification.rarity && <Text style={[styles.rarity, { color: TYPE_COLORS.loot }]}>{notification.rarity.toUpperCase()}</Text>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    bottom: 90,
    left: 16,
    right: 16,
    gap: 8,
    zIndex: 999,
  },
  toast: {
    backgroundColor: "rgba(9,12,19,0.65)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
    borderLeftWidth: 3,
    borderRadius: 10,
    padding: 12,
  },
  msg: {
    color: COLORS.text,
    fontSize: 13,
    fontFamily: FONTS.semiBold,
  },
  rarity: {
    fontSize: 10,
    fontFamily: FONTS.bold,
    letterSpacing: 1.5,
    marginTop: 2,
  },
  streakLostHeader: {
    flexDirection: "row",
    alignItems:    "center",
    gap:           6,
    marginBottom:  4,
  },
  streakLostCaption: {
    fontFamily:    FONTS.monoBold,
    fontSize:      10,
    letterSpacing: 1.6,
    color:         "rgba(255,255,255,0.55)",
  },
});
