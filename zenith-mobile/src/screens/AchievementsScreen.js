import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, SafeAreaView,
  ActivityIndicator, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import ScreenHeader from "../components/ScreenHeader";
import AchievementMedallion from "../components/AchievementMedallion";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import { fetchAchievements } from "../services/api";
import { splitAwards, remainingText, progressFraction } from "../utils/awardsView";

const TEXT_SCALE_CAP    = 1.25;
const LOCKED_PREVIEW    = 5;
const SOFT_WHITE        = "rgba(255,255,255,0.8)";

function formatShortDate(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function Hero({ achievement, alsoClose, accentColor }) {
  const left = remainingText(achievement);
  const alsoLine = alsoClose.map(item => item.title).join(" · ");

  return (
    <View style={styles.hero} accessible accessibilityLabel={`${achievement.title}, ${left}`}>
      <AchievementMedallion
        achievementKey={achievement.key}
        category={achievement.category}
        rarity={achievement.lootRarity}
        state="progress"
        progress={progressFraction(achievement)}
        accentColor={accentColor}
        size={104}
      />
      <View style={styles.heroText}>
        <Text style={styles.heroTitle} maxFontSizeMultiplier={TEXT_SCALE_CAP}>{achievement.title}</Text>
        <Text style={styles.heroLeft} maxFontSizeMultiplier={TEXT_SCALE_CAP}>{left}</Text>
        {alsoLine !== "" && (
          <Text style={styles.heroAlso} maxFontSizeMultiplier={TEXT_SCALE_CAP}>Also close: {alsoLine}</Text>
        )}
      </View>
    </View>
  );
}

function Tile({ medallion, title, detail, dimmed = false, accessibilityLabel }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={accessibilityLabel}>
      {medallion}
      <Text style={[styles.tileTitle, dimmed && styles.tileTitleDimmed]} maxFontSizeMultiplier={TEXT_SCALE_CAP}>
        {title}
      </Text>
      <Text style={styles.tileDetail} maxFontSizeMultiplier={TEXT_SCALE_CAP}>{detail}</Text>
    </View>
  );
}

function EarnedTile({ achievement, accentColor }) {
  const date   = formatShortDate(achievement.unlocked_at);
  const detail = [achievement.lootRarity, date].filter(Boolean).join(" · ");

  return (
    <Tile
      title={achievement.title}
      detail={detail}
      accessibilityLabel={`${achievement.title}, earned${date ? " " + date : ""}`}
      medallion={
        <AchievementMedallion
          achievementKey={achievement.key}
          category={achievement.category}
          rarity={achievement.lootRarity}
          state="lit"
          accentColor={accentColor}
          glow
        />
      }
    />
  );
}

function LockedTile({ achievement, accentColor }) {
  const threshold   = Number(achievement.threshold ?? 0);
  const progress    = Number(achievement.progress ?? 0);
  const hasProgress = threshold > 1 && progress > 0;
  const detail = threshold > 1
    ? `${achievement.category} · ${progress.toLocaleString()} / ${threshold.toLocaleString()}`
    : achievement.category;

  return (
    <Tile
      dimmed
      title={achievement.title}
      detail={detail}
      accessibilityLabel={`${achievement.title}, locked. ${detail}`}
      medallion={
        <AchievementMedallion
          achievementKey={achievement.key}
          category={achievement.category}
          rarity={achievement.lootRarity}
          state={hasProgress ? "progress" : "locked"}
          progress={progressFraction(achievement)}
          accentColor={accentColor}
        />
      }
    />
  );
}

export default function AchievementsScreen({ navigation }) {
  const { accentColor } = useTheme() || {};
  const { clearAchievementsUnseen, refreshToken } = useUser() || {};
  const activeAccentColor = accentColor || COLORS.accent;

  const [achievements, setAchievements] = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [refreshing,   setRefreshing]   = useState(false);
  const [loadError,    setLoadError]    = useState(false);
  const [showLocked,   setShowLocked]   = useState(false);

  const loadAchievements = useCallback(async () => {
    try {
      await refreshToken();
      const response = await fetchAchievements();
      setAchievements(response.data.achievements ?? []);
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
        <ScreenHeader title="Achievements" onBack={() => navigation.goBack()} />
        <ActivityIndicator color={activeAccentColor} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.root}>
        <ScreenHeader title="Achievements" onBack={() => navigation.goBack()} />
        <View style={styles.errorState}>
          <Ionicons name="trophy-outline" size={32} color="rgba(255,255,255,0.2)" style={styles.errorIcon} />
          <Text style={styles.errorTitle}>Couldn't load achievements</Text>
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

  const { earned, hero, alsoClose, lockedRest } = splitAwards(achievements);

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Achievements" onBack={() => navigation.goBack()} />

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
        {hero && <Hero achievement={hero} alsoClose={alsoClose} accentColor={activeAccentColor} />}

        {earned.length > 0 && (
          <View style={styles.grid}>
            {earned.map(achievement => (
              <EarnedTile key={achievement.key} achievement={achievement} accentColor={activeAccentColor} />
            ))}
          </View>
        )}

        {lockedRest.length > 0 && (
          <>
            <TouchableOpacity
              style={styles.lockedStrip}
              onPress={() => setShowLocked(previous => !previous)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityState={{ expanded: showLocked }}
              accessibilityLabel={`${lockedRest.length} more to find. ${showLocked ? "Hide them" : "Show them"}`}
            >
              <View style={styles.lockedPreview}>
                {lockedRest.slice(0, LOCKED_PREVIEW).map((achievement, index) => (
                  <View key={achievement.key} style={index > 0 && styles.lockedPreviewOverlap}>
                    <AchievementMedallion
                      achievementKey={achievement.key}
                      category={achievement.category}
                      state="locked"
                      accentColor={activeAccentColor}
                      size={34}
                    />
                  </View>
                ))}
              </View>
              <Text style={styles.lockedStripText} maxFontSizeMultiplier={TEXT_SCALE_CAP}>
                {lockedRest.length} more to find
              </Text>
              <Ionicons name={showLocked ? "chevron-up" : "chevron-forward"} size={18} color={SOFT_WHITE} />
            </TouchableOpacity>

            {showLocked && (
              <View style={styles.grid}>
                {lockedRest.map(achievement => (
                  <LockedTile key={achievement.key} achievement={achievement} accentColor={activeAccentColor} />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "transparent" },

  scroll:  { flex: 1 },
  content: {
    width:         "100%",
    maxWidth:      560,
    alignSelf:     "center",
    padding:       SPACING.screenPadding,
    paddingBottom: 40,
    gap:           12,
  },

  errorState:      { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 32 },
  errorIcon:       { marginBottom: 4 },
  errorTitle:      { color: COLORS.text, fontSize: 16, fontFamily: FONTS.bold },
  errorDetail:     { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, textAlign: "center" },
  retryButton:     { marginTop: 12, borderWidth: 1, borderRadius: RADIUS.small, paddingHorizontal: 24, paddingVertical: 10 },
  retryButtonText: { fontSize: 14, fontFamily: FONTS.semiBold },

  hero: {
    flexDirection:   "row",
    alignItems:      "center",
    gap:             16,
    padding:         16,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.large,
    backgroundColor: SURFACE.readable,
  },
  heroText:  { flex: 1, gap: 4 },
  heroTitle: { color: COLORS.text, fontSize: 24, lineHeight: 28, fontFamily: FONTS.black },
  heroLeft:  { color: SOFT_WHITE, fontSize: 13, fontFamily: FONTS.monoBold },
  heroAlso:  { marginTop: 6, color: SOFT_WHITE, fontSize: 12, lineHeight: 17, fontFamily: FONTS.regular },

  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  tile: {
    width:           "48.5%",
    alignItems:      "center",
    gap:             10,
    padding:         14,
    overflow:        "hidden",
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.large,
    backgroundColor: SURFACE.readable,
  },
  tileTitle:        { color: COLORS.text, fontSize: 16, lineHeight: 20, fontFamily: FONTS.black, textAlign: "center" },
  tileTitleDimmed:  { color: SOFT_WHITE },
  tileDetail:       { color: SOFT_WHITE, fontSize: 11, fontFamily: FONTS.monoBold, textAlign: "center" },

  lockedStrip: {
    flexDirection:   "row",
    alignItems:      "center",
    gap:             12,
    padding:         14,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.large,
    backgroundColor: SURFACE.readable,
  },
  lockedPreview:        { flexDirection: "row" },
  lockedPreviewOverlap: { marginLeft: -12 },
  lockedStripText:      { flex: 1, color: COLORS.text, fontSize: 15, fontFamily: FONTS.semiBold },
});
