import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, ActivityIndicator, ScrollView, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ScreenHeader from "../components/ScreenHeader";
import IconLabel from "../components/IconLabel";
import SkillIcon from "../components/SkillIcon";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import { fetchWeeklyRecap } from "../services/api";
import { shareViewAsImage } from "../utils/shareCard";
import { formatDuration } from "../utils/formatDuration";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";

// "This week" is the same rolling 7-day window as the Sunday push notification
// (backend/cron/weeklySummary.js), not a Monday-Sunday calendar week — the base
// card is free on every tier (it's just a record of sessions already completed,
// gating it would punish work someone already did). Only the multi-week trend
// below it is PRO+, same depth-scaling shape as History and Insights.
export default function WeeklyRecapScreen({ navigation }) {
  const { user, refreshToken } = useUser() || {};
  const { accentColor } = useTheme() || {};
  const activeAccentColor = accentColor || COLORS.accent;
  const isProPlus = (user?.account_tier ?? 0) >= 1;

  const [recap,      setRecap]      = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError,  setLoadError]  = useState(false);

  const shareRef = useRef(null);

  const load = useCallback(async () => {
    try {
      await refreshToken();
      const response = await fetchWeeklyRecap();
      setRecap(response.data);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshToken]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const handleShare = () => shareViewAsImage(shareRef, "Share your week");

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <ScreenHeader title="Weekly Recap" onBack={() => navigation.goBack()} />
        <ActivityIndicator color={activeAccentColor} style={styles.spinner} />
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.root}>
        <ScreenHeader title="Weekly Recap" onBack={() => navigation.goBack()} />
        <View style={styles.errorState}>
          <Ionicons name="calendar-outline" size={32} color="rgba(255,255,255,0.2)" />
          <Text style={styles.errorTitle}>Couldn't load this week</Text>
          <Text style={styles.errorDetail}>Check your connection and try again</Text>
          <TouchableOpacity
            style={[styles.retryButton, { borderColor: activeAccentColor + "55" }]}
            onPress={() => { setLoading(true); load(); }}
            accessibilityRole="button"
            accessibilityLabel="Try again"
          >
            <Text style={[styles.retryText, { color: activeAccentColor }]}>Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const thisWeek = recap?.thisWeek ?? { session_count: 0, total_minutes: 0, top_skill: null };
  const trend    = recap?.trend ?? null;
  const maxTrendMinutes = Math.max(1, ...(trend ?? []).map(week => week.total_minutes));

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Weekly Recap" onBack={() => navigation.goBack()}>
        <TouchableOpacity onPress={handleShare} hitSlop={10} accessibilityRole="button" accessibilityLabel="Share your week">
          <Ionicons name="share-outline" size={22} color={activeAccentColor} />
        </TouchableOpacity>
      </ScreenHeader>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={activeAccentColor} />
        }
      >
        <View ref={shareRef} collapsable={false} style={styles.shareCard}>
          <Text style={styles.eyebrow}>THIS WEEK</Text>

          {thisWeek.session_count === 0 ? (
            <Text style={styles.emptyText}>No sessions yet this week — there's still time</Text>
          ) : (
            <>
              <View style={styles.statRow}>
                <Text style={styles.bigStat}>{thisWeek.session_count}</Text>
                <Text style={styles.bigStatLabel}>{thisWeek.session_count === 1 ? "session" : "sessions"}</Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.bigStat}>{formatDuration(thisWeek.total_minutes)}</Text>
                <Text style={styles.bigStatLabel}>focused</Text>
              </View>
              {thisWeek.top_skill && (
                <View style={styles.topSkillRow}>
                  <SkillIcon skill={thisWeek.top_skill} size={18} color={SKILL_COLORS[thisWeek.top_skill.toUpperCase()] || activeAccentColor} />
                  <Text style={styles.topSkillText}>Mostly {thisWeek.top_skill}</Text>
                </View>
              )}
            </>
          )}
        </View>

        <View style={styles.trendSection}>
          <IconLabel icon="trending-up-outline" textStyle={styles.sectionLabel}>TREND</IconLabel>

          {isProPlus ? (
            trend && trend.length > 0 ? (
              <View style={styles.trendCard}>
                {trend.map(week => (
                  <View key={week.week_start} style={styles.trendRow}>
                    <View style={styles.trendBarTrack}>
                      <View
                        style={[
                          styles.trendBarFill,
                          { backgroundColor: activeAccentColor, width: `${Math.max(4, 100 * week.total_minutes / maxTrendMinutes)}%` },
                        ]}
                      />
                    </View>
                    <Text style={styles.trendMinutes}>{formatDuration(week.total_minutes)}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.trendCard}>
                <Text style={styles.emptyText}>Not enough history yet to show a trend</Text>
              </View>
            )
          ) : (
            <View style={[styles.upsellCard, { borderColor: activeAccentColor + "33" }]}>
              <Text style={styles.upsellText}>See how this week compares to past weeks</Text>
              <TouchableOpacity
                style={[styles.upsellButton, { borderColor: activeAccentColor }]}
                onPress={() => navigation.navigate("Settings")}
                accessibilityRole="button"
                accessibilityLabel="Upgrade"
              >
                <Text style={[styles.upsellButtonText, { color: activeAccentColor }]}>Upgrade</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, gap: SPACING.cardGap },
  spinner: { marginTop: 40 },

  errorState:  { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 32 },
  errorTitle:  { color: COLORS.text, fontSize: 16, fontFamily: FONTS.bold, marginTop: 6 },
  errorDetail: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, textAlign: "center" },
  retryButton: { marginTop: 8, borderWidth: 1, borderRadius: RADIUS.small, paddingHorizontal: 18, paddingVertical: 10 },
  retryText:   { fontSize: 13, fontFamily: FONTS.semiBold },

  shareCard: {
    backgroundColor: SURFACE.card,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.large,
    padding:         SPACING.cardPadding,
    gap:             10,
  },
  eyebrow: {
    color:         COLORS.textMuted,
    fontSize:      11,
    letterSpacing: 2,
    textTransform: "uppercase",
    fontFamily:    FONTS.bold,
  },
  emptyText: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular },

  statRow:      { flexDirection: "row", alignItems: "baseline", gap: 8 },
  bigStat:      { color: COLORS.text, fontSize: 28, fontFamily: FONTS.monoBold },
  bigStatLabel: { color: COLORS.textMuted, fontSize: 14, fontFamily: FONTS.regular },

  topSkillRow:  { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  topSkillText: { color: COLORS.text, fontSize: 14, fontFamily: FONTS.semiBold },

  trendSection: { gap: 8 },
  sectionLabel: {
    color:         COLORS.textMuted,
    fontSize:      11,
    letterSpacing: 2,
    textTransform: "uppercase",
    fontFamily:    FONTS.bold,
  },
  trendCard: {
    backgroundColor: SURFACE.card,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.medium,
    padding:         SPACING.cardPadding,
    gap:             10,
  },
  trendRow:      { flexDirection: "row", alignItems: "center", gap: 10 },
  trendBarTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" },
  trendBarFill:  { height: "100%", borderRadius: 4 },
  trendMinutes:  { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.mono, width: 52, textAlign: "right" },

  upsellCard: {
    borderWidth:   1,
    borderRadius:  RADIUS.medium,
    padding:       SPACING.cardPadding,
    alignItems:    "center",
    gap:           10,
  },
  upsellText:       { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, textAlign: "center" },
  upsellButton:      { borderWidth: 1, borderRadius: RADIUS.small, paddingHorizontal: 18, paddingVertical: 9 },
  upsellButtonText:  { fontSize: 13, fontFamily: FONTS.semiBold },
});
