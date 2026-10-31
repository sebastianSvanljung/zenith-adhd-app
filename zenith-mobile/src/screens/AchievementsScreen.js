import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, SafeAreaView,
  ActivityIndicator, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import ScreenHeader from "../components/ScreenHeader";
import IconLabel from "../components/IconLabel";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import { RARITY_COLORS } from "../constants/loot";
import { fetchAchievements } from "../services/api";
import { splitAwards, groupByCategory, remainingText, progressFraction, stripFinalPeriod } from "../utils/awardsView";

const MEDALS_BY_RARITY = {
  Uncommon:  1,
  Rare:      2,
  Epic:      3,
  Legendary: 4,
  Mythic:    4,
};

const TILES_PER_ROW = 3;

function rarityColorOf(achievement, accentColor) {
  return RARITY_COLORS[achievement.lootRarity?.toLowerCase()] ?? accentColor;
}

function formatShortDate(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function formatUnlockDate(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function chunk(list, size) {
  const rows = [];
  for (let index = 0; index < list.length; index += size) rows.push(list.slice(index, index + size));
  return rows;
}

function Medals({ achievement, color, unlocked, size }) {
  const count = MEDALS_BY_RARITY[achievement.lootRarity] ?? 1;
  return (
    <View style={styles.medalRow}>
      {Array.from({ length: count }).map((_, index) => (
        <Ionicons
          key={index}
          name={unlocked ? "medal" : "medal-outline"}
          size={size}
          color={unlocked ? color : "rgba(255,255,255,0.3)"}
        />
      ))}
    </View>
  );
}

// The few awards closest to done. This is the part of the screen that answers
// "what should I do next", so it leads.
function NextUpCard({ achievement, accentColor }) {
  const color = rarityColorOf(achievement, accentColor);
  const left  = remainingText(achievement);

  return (
    <View style={styles.nextCard} accessible accessibilityLabel={`${achievement.title}, ${left}`}>
      <View style={styles.nextTop}>
        <Text style={styles.nextTitle} numberOfLines={1}>{achievement.title}</Text>
        <Text style={[styles.nextLeft, { color }]}>{left}</Text>
      </View>
      <Text style={styles.nextDescription}>{stripFinalPeriod(achievement.description)}</Text>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progressFraction(achievement) * 100}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

// Earned awards as a shelf: bright, compact, and easy to look over.
function EarnedTile({ achievement, accentColor }) {
  const color = rarityColorOf(achievement, accentColor);
  const date  = formatShortDate(achievement.unlocked_at);

  return (
    <View
      style={[styles.tile, { borderColor: color + "66" }]}
      accessible
      accessibilityLabel={`${achievement.title}, earned${date ? " " + date : ""}`}
    >
      <Medals achievement={achievement} color={color} unlocked size={18} />
      <Text style={styles.tileTitle} numberOfLines={2}>{achievement.title}</Text>
      {date && <Text style={styles.tileDate}>{date}</Text>}
    </View>
  );
}

function LockedCard({ achievement, accentColor }) {
  const color = rarityColorOf(achievement, accentColor);

  const threshold = Number(achievement.threshold ?? 0);
  const progress  = Number(achievement.progress ?? 0);
  const hasProgress = threshold > 1 && progress > 0;

  return (
    <View style={styles.lockedCard}>
      <View style={styles.iconColumn}>
        <Medals achievement={achievement} color={color} unlocked={false} size={15} />
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.lockedTitle}>{achievement.title}</Text>
        <Text style={styles.lockedDescription}>{stripFinalPeriod(achievement.description)}</Text>

        {hasProgress && (
          <View style={styles.progressGroup}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressFraction(achievement) * 100}%`, backgroundColor: color }]} />
            </View>
            <Text style={styles.progressLabel}>
              {progress.toLocaleString()} / {threshold.toLocaleString()}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

export default function AchievementsScreen({ navigation }) {
  const { accentColor } = useTheme() || {};
  const { clearAchievementsUnseen, refreshToken } = useUser() || {};
  const activeAccentColor = accentColor || COLORS.accent;

  const [achievements,  setAchievements]  = useState([]);
  const [unlockedCount, setUnlockedCount] = useState(0);
  const [totalCount,    setTotalCount]    = useState(0);
  const [loading,       setLoading]       = useState(true);
  const [refreshing,    setRefreshing]    = useState(false);
  const [loadError,     setLoadError]     = useState(false);
  const [showLocked,    setShowLocked]    = useState(false);

  const loadAchievements = useCallback(async () => {
    try {
      await refreshToken();
      const response = await fetchAchievements();
      setAchievements(response.data.achievements ?? []);
      setUnlockedCount(response.data.unlocked_count ?? 0);
      setTotalCount(response.data.total_count ?? 0);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshToken]);

  useEffect(() => { loadAchievements(); }, [loadAchievements]);

  useEffect(() => { clearAchievementsUnseen?.(); }, [clearAchievementsUnseen]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAchievements();
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <ScreenHeader title="Awards" onBack={() => navigation.goBack()} />
        <ActivityIndicator color={activeAccentColor} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.root}>
        <ScreenHeader title="Awards" onBack={() => navigation.goBack()} />
        <View style={styles.errorState}>
          <Ionicons name="trophy-outline" size={32} color="rgba(255,255,255,0.2)" style={styles.errorIcon} />
          <Text style={styles.errorTitle}>Couldn't load awards</Text>
          <Text style={styles.errorDetail}>Check your connection and try again</Text>
          <TouchableOpacity
            style={[styles.retryButton, { borderColor: activeAccentColor + "55" }]}
            onPress={() => { setLoading(true); loadAchievements(); }}
          >
            <Text style={[styles.retryButtonText, { color: activeAccentColor }]}>Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const { earned, nextUp, lockedRest } = splitAwards(achievements);
  const completionPercent = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Awards" subtitle={`${unlockedCount} of ${totalCount} earned`} onBack={() => navigation.goBack()}>
        <Text style={[styles.completionValue, { color: activeAccentColor }]}>{completionPercent}%</Text>
      </ScreenHeader>

      <View style={styles.completionTrack}>
        <View style={[
          styles.completionFill,
          { width: `${completionPercent}%`, backgroundColor: activeAccentColor },
        ]} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        // Without this the list won't bounce when the content is shorter than the
        // screen, and RefreshControl can only fire on a bounce.
        alwaysBounceVertical
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={activeAccentColor} />
        }
      >
        {nextUp.length > 0 && (
          <View style={styles.section}>
            <IconLabel icon="flash-outline" textStyle={styles.sectionLabel}>NEXT UP</IconLabel>
            {nextUp.map(achievement => (
              <NextUpCard key={achievement.key} achievement={achievement} accentColor={activeAccentColor} />
            ))}
          </View>
        )}

        {earned.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <IconLabel icon="ribbon-outline" textStyle={styles.sectionLabel}>EARNED</IconLabel>
              <Text style={styles.sectionCount}>{earned.length}</Text>
            </View>
            {chunk(earned, TILES_PER_ROW).map((row, rowIndex) => (
              <View key={rowIndex} style={styles.tileRow}>
                {row.map(achievement => (
                  <EarnedTile key={achievement.key} achievement={achievement} accentColor={activeAccentColor} />
                ))}
                {/* Keeps a short last row's tiles the same width as the rest. */}
                {Array.from({ length: TILES_PER_ROW - row.length }).map((_, spacerIndex) => (
                  <View key={`spacer-${spacerIndex}`} style={styles.tileSpacer} />
                ))}
              </View>
            ))}
          </View>
        )}

        {lockedRest.length > 0 && (
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.lockedRow}
              onPress={() => setShowLocked(previous => !previous)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityState={{ expanded: showLocked }}
              accessibilityLabel={`${lockedRest.length} more locked. ${showLocked ? "Hide them" : "Show them"}`}
            >
              <Ionicons name="lock-closed-outline" size={18} color={COLORS.textMuted} />
              <Text style={styles.lockedRowText}>
                {lockedRest.length} more locked
                <Text style={styles.lockedRowHint}>  ·  Closest First</Text>
              </Text>
              <Ionicons name={showLocked ? "chevron-up" : "chevron-forward"} size={18} color="rgba(255,255,255,0.4)" />
            </TouchableOpacity>

            {showLocked && groupByCategory(lockedRest).map(({ category, items }) => (
              <View key={category} style={styles.categoryBlock}>
                <Text style={styles.categoryLabel}>{category.toUpperCase()}</Text>
                {items.map(achievement => (
                  <LockedCard key={achievement.key} achievement={achievement} accentColor={activeAccentColor} />
                ))}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "transparent" },

  completionValue: { fontSize: 18, fontFamily: FONTS.bold },
  completionTrack: {
    height:          3,
    backgroundColor: "rgba(255,255,255,0.07)",
    overflow:        "hidden",
  },
  completionFill: { height: "100%" },

  scroll:  { flex: 1 },
  content: { padding: SPACING.screenPadding, paddingBottom: 40, gap: 22 },

  errorState:      { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 32 },
  errorIcon:       { fontSize: 32, color: "rgba(255,255,255,0.2)", marginBottom: 4 },
  errorTitle:      { color: COLORS.text, fontSize: 16, fontFamily: FONTS.bold },
  errorDetail:     { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, textAlign: "center" },
  retryButton:     { marginTop: 12, borderWidth: 1, borderRadius: RADIUS.small, paddingHorizontal: 24, paddingVertical: 10 },
  retryButtonText: { fontSize: 14, fontFamily: FONTS.semiBold },

  section:       { gap: 10 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionLabel: {
    color:         "rgba(255,255,255,0.55)",
    fontSize:      11,
    fontFamily:    FONTS.monoBold,
    letterSpacing: 2.5,
  },
  sectionCount: { color: "rgba(255,255,255,0.55)", fontSize: 11, fontFamily: FONTS.monoBold },

  // Next up
  nextCard: {
    gap:             7,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.medium,
    padding:         14,
    backgroundColor: SURFACE.card,
  },
  nextTop:         { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  nextTitle:       { flexShrink: 1, color: COLORS.text, fontSize: 15, fontFamily: FONTS.bold },
  nextLeft:        { fontSize: 12, fontFamily: FONTS.monoBold },
  nextDescription: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, lineHeight: 17 },

  progressTrack: {
    flex:            1,
    height:          4,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius:    2,
    overflow:        "hidden",
  },
  progressFill: { height: "100%", borderRadius: 2 },

  // Earned shelf
  tileRow:    { flexDirection: "row", gap: 8 },
  tileSpacer: { flex: 1 },
  tile: {
    flex:            1,
    minHeight:       92,
    alignItems:      "center",
    justifyContent:  "center",
    gap:             6,
    borderWidth:     1,
    borderRadius:    RADIUS.medium,
    paddingVertical: 12,
    paddingHorizontal: 6,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  tileTitle: { color: COLORS.text, fontSize: 12, fontFamily: FONTS.bold, textAlign: "center", lineHeight: 15 },
  tileDate:  { color: "rgba(255,255,255,0.55)", fontSize: 11, fontFamily: FONTS.monoBold },

  medalRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 3, maxWidth: 54 },

  // Locked
  lockedRow: {
    flexDirection:   "row",
    alignItems:      "center",
    gap:             10,
    minHeight:       48,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.medium,
    paddingHorizontal: 14,
    backgroundColor: SURFACE.card,
  },
  lockedRowText: { flex: 1, color: COLORS.text, fontSize: 14, fontFamily: FONTS.semiBold },
  lockedRowHint: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular },

  categoryBlock: { gap: 8, marginTop: 6 },
  categoryLabel: {
    color:         "rgba(255,255,255,0.55)",
    fontSize:      11,
    fontFamily:    FONTS.monoBold,
    letterSpacing: 2.5,
  },

  lockedCard: {
    flexDirection:   "row",
    alignItems:      "center",
    gap:             12,
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.07)",
    borderRadius:    RADIUS.medium,
    padding:         12,
    backgroundColor: SURFACE.card,
  },
  iconColumn:        { width: 54, alignItems: "center", justifyContent: "center" },
  cardBody:          { flex: 1 },
  lockedTitle:       { color: "rgba(255,255,255,0.7)", fontSize: 14, fontFamily: FONTS.semiBold },
  lockedDescription: { color: "rgba(255,255,255,0.6)", fontSize: 12, marginTop: 2, lineHeight: 17 },

  progressGroup: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  progressLabel: { color: "rgba(255,255,255,0.6)", fontSize: 11, fontFamily: FONTS.monoBold, flexShrink: 0 },
});
