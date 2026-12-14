import React from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, SafeAreaView, Share } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import ScreenHeader from "../components/ScreenHeader";
import IconLabel from "../components/IconLabel";
import SoftGlow from "../components/SoftGlow";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import { fetchInviteCode } from "../services/api";
import { useNow } from "../hooks/useNow";
import { clockRowAt } from "../constants/neural";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";

export default function MoreScreen({ navigation }) {
  const { achievementsUnseen, releaseNotesUnseen, user, refreshToken } = useUser() || {};
  const { accentColor } = useTheme() || {};
  const isProPlus = (user?.account_tier ?? 0) >= 1;
  const clockRow = clockRowAt(useNow().getHours());
  const planName = user?.role === "PRO" || user?.role === "ELITE" ? user.role : "Free";

  // Separate from FriendsScreen's own share (that one hands a raw code to
  // someone who already has the app). This one is for someone who doesn't —
  // the link opens a public web page, not an in-app redemption flow, so it
  // works for a share-sheet recipient with nothing installed yet.
  const handleInviteFriend = async () => {
    try {
      await refreshToken();
      const response = await fetchInviteCode();
      const code = response.data?.code;
      if (!code) return;
      await Share.share({
        message: `I've been using Tamiro to actually get stuff done — turns focus sessions into XP and loot instead of just a to-do list. Give it a look: https://tamiroapp.org/invite/${code}`,
      });
    } catch {}
  };

  // Grouped rather than one flat list — six equal-weight rows in a row gives
  // nothing for the eye to filter by, and this app has already fixed the same
  // problem once before (the MissionForm skill picker) for the same reason.
  //
  // Leaderboard and Focus Together are hidden for now, not removed — both
  // rank/pair you against friends on the app, and the real user count is too
  // small right now for either to show anyone anything. The screens, routes
  // and backend both still exist; bring back a "Social" group once there's an
  // actual reason to. Until then, Invite a Friend stands alone and doesn't
  // need a whole section header for one row.
  const groups = [
    {
      label: "Personal Progress",
      icon:  "trending-up-outline",
      rows: [
        { key: "Awards",      label: "Achievements",  icon: "trophy-outline",    badge: achievementsUnseen },
        { key: "Insights",    label: "Insights",      icon: "analytics-outline", badge: false, proOnly: true },
        { key: "History",     label: "History",       icon: "time-outline",      badge: false },
        { key: "NeuralClock", label: "Neural Clock",  icon: "partly-sunny-outline", badge: false, detail: clockRow && `${clockRow.name} now`, dotColor: clockRow?.color },
      ],
    },
    {
      label: "About & Settings",
      icon:  "options-outline",
      rows: [
        { key: "InviteFriend", label: "Invite a Friend", icon: "paper-plane-outline", badge: false, onPress: handleInviteFriend },
        { key: "ReleaseNotes", label: "Release Notes",   icon: "newspaper-outline",   badge: releaseNotesUnseen },
        { key: "Plan",         label: "Your plan",       icon: "diamond-outline",     badge: false, detail: planName },
        { key: "Settings",     label: "Settings",        icon: "settings-outline",   badge: false },
      ],
    },
  ];

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="More" />
      <ScrollView contentContainerStyle={styles.content}>
        {groups.map((group, groupIndex) => (
          <View key={groupIndex} style={styles.group}>
            {group.label && (
              <SoftGlow>
                <View accessibilityRole="header">
                  <IconLabel icon={/** @type {import("../types").IoniconName} */ (group.icon)} textStyle={styles.groupLabel}>
                    {group.label}
                  </IconLabel>
                </View>
              </SoftGlow>
            )}
            <View style={styles.list}>
              {group.rows.map(row => (
                <TouchableOpacity
                  key={row.key}
                  style={styles.row}
                  onPress={() => {
                    Haptics.selectionAsync();
                    if (row.onPress) row.onPress(); else navigation.navigate(row.key);
                  }}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={[row.label, row.detail, row.badge && "new items"].filter(Boolean).join(", ")}
                >
                  <View style={styles.rowLeft}>
                    <Ionicons name={/** @type {import("../types").IoniconName} */ (row.icon)} size={20} color={accentColor || COLORS.accent} />
                    <Text style={styles.rowLabel}>{row.label}</Text>
                    {row.proOnly && !isProPlus && (
                      <View style={[styles.proTag, { backgroundColor: accentColor || COLORS.accent, borderColor: accentColor || COLORS.accent }]}>
                        <Text style={styles.proTagText}>PRO</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.rowRight}>
                    {row.dotColor && <View style={[styles.dot, { backgroundColor: row.dotColor }]} />}
                    {row.detail && <Text style={styles.rowDetail}>{row.detail}</Text>}
                    {row.badge && <View style={[styles.dot, { backgroundColor: accentColor || COLORS.accent }]} />}
                    <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: 16, paddingBottom: 32, gap: 8 },

  group:      { gap: 0 },
  // The same small section label Shop uses.
  groupLabel: {
    color:         "#ffffff",
    fontSize:      12,
    letterSpacing: 2,
    textTransform: "uppercase",
    fontFamily:    FONTS.bold,
  },

  list: { gap: 10 },
  row: {
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "space-between",
    backgroundColor:   SURFACE.readable,
    borderWidth:       1,
    borderColor:       SURFACE.cardBorder,
    borderRadius:      RADIUS.medium,
    paddingVertical:   16,
    paddingHorizontal: 16,
  },
  rowLeft:  { flexDirection: "row", alignItems: "center", gap: 12 },
  proTag: {
    borderWidth:       1,
    borderRadius:      4,
    paddingHorizontal: 6,
    paddingVertical:   2,
  },
  proTagText: {
    color:         COLORS.onAccent,
    fontSize:      10,
    fontFamily:    FONTS.monoBold,
    letterSpacing: 0.5,
  },
  rowRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowLabel: { color: COLORS.text, fontSize: 15, fontFamily: FONTS.semiBold },
  rowDetail: { color: COLORS.white, fontSize: 12, fontFamily: FONTS.semiBold },
  dot:      { width: 8, height: 8, borderRadius: 4 },
});
