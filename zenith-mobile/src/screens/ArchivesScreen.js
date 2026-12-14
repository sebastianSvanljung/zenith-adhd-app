import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, ScrollView, StyleSheet,
  SafeAreaView, ActivityIndicator, RefreshControl, TouchableOpacity, Alert,
} from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Ionicons } from "@expo/vector-icons";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import ScreenHeader from "../components/ScreenHeader";
import SectionCard from "../components/SectionCard";
import HistorySummary from "../components/HistorySummary";
import HistoryDay from "../components/HistoryDay";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import { fetchSummitHistory, exportSessionsCsv } from "../services/api";
import { PLAN_LIMITS } from "../constants/plans";

// A year of sessions is too many rows to draw at once, so older days wait for a tap.
const DAYS_PER_PAGE = 30;
const PLAN_NAMES = ["FREE", "PRO", "ELITE"];
const HISTORY_LABELS = {
  FREE:  `last ${PLAN_LIMITS.historyDays.FREE} days`,
  PRO:   `last ${PLAN_LIMITS.historyDays.PRO} days`,
  ELITE: "last 12 months",
};

function startOfDay(value) {
  const dayStart = new Date(value);
  dayStart.setHours(0, 0, 0, 0);
  return dayStart;
}

function describeDay(date) {
  const today     = startOfDay(new Date());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date.getTime() === today.getTime())     return "Today";
  if (date.getTime() === yesterday.getTime()) return "Yesterday";

  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day:     "numeric",
    month:   "short",
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  });
}

function groupSessionsByDay(sessions) {
  const groups     = [];
  const groupByKey = new Map();

  [...sessions]
    .sort((first, second) => new Date(second.completed_at).getTime() - new Date(first.completed_at).getTime())
    .forEach(session => {
      const sessionDay = startOfDay(session.completed_at ?? new Date());
      const groupKey   = sessionDay.toDateString();

      let group = groupByKey.get(groupKey);
      if (!group) {
        group = { key: groupKey, label: describeDay(sessionDay), totalMinutes: 0, sessions: [] };
        groupByKey.set(groupKey, group);
        groups.push(group);
      }

      group.sessions.push(session);
      group.totalMinutes += Number(session.minutes) || 0;
    });

  return groups;
}

export default function ArchivesScreen({ navigation }) {
  const { user, refreshToken, planPending } = useUser();
  const { accentColor } = useTheme();
  const [sessions,   setSessions]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting,  setExporting]  = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [shownDays,  setShownDays]  = useState(DAYS_PER_PAGE);
  const [loadError,  setLoadError]  = useState(false);

  // Keeps the row's rating and note in step with what was just saved, so the list
  // is right immediately instead of waiting for the next refresh.
  const updateReflection = (sessionId, changes) => {
    setSessions(previous => previous.map(session => {
      if (session.id !== sessionId) return session;
      const updated = { ...session };
      if ("rating" in changes) updated.reflection_rating = changes.rating;
      if ("note" in changes)   updated.reflection_note   = changes.note;
      return updated;
    }));
  };

  const accountTier  = user?.account_tier ?? 0;
  const isPro        = accountTier >= 1;
  const historyLabel = HISTORY_LABELS[PLAN_NAMES[Math.min(accountTier, 2)]];

  const loadSessions = useCallback(
    () =>
      refreshToken()
        .then(() => fetchSummitHistory(PLAN_LIMITS.historyRows))
        .then(response => {
          setSessions(Array.isArray(response.data) ? response.data : []);
          setLoadError(false);
        })
        // Whatever is already on screen stays: a failed request says nothing about the history.
        .catch(() => setLoadError(true))
        .finally(() => setLoading(false)),
    [refreshToken],
  );

  // planPending turns false once the server knows of a plan just bought: load again then.
  useEffect(() => { loadSessions(); }, [loadSessions, user?.id, accountTier, planPending]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadSessions();
    setRefreshing(false);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await refreshToken();
      const response = await exportSessionsCsv();

      const csvFile = new File(Paths.cache, "tamiro-sessions.csv");
      csvFile.create({ overwrite: true });
      csvFile.write(response.data);

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert("Sharing unavailable", "Your device doesn't support sharing files.");
        return;
      }

      await Sharing.shareAsync(csvFile.uri, {
        mimeType: "text/csv",
        dialogTitle: "Export session history",
        UTI: "public.comma-separated-values-text",
      });
    } catch (exportError) {
      console.error("[ArchivesScreen] CSV export failed:", exportError?.message);
      Alert.alert("Export failed", "Could not export session data. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const prestiges     = (user?.mastery ?? []).reduce((sum, skill) => sum + (skill.prestige_level ?? 0), 0);
  const lifetimeXP    = user?.total_xp ?? 0;
  const windowMinutes = sessions.reduce((total, session) => total + (Number(session.minutes) || 0), 0);
  const sessionGroups = groupSessionsByDay(sessions);
  // With nothing loaded, zeros or "no sessions" would be claims the app can't make.
  const nothingLoaded = loadError && sessions.length === 0;

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="History" onBack={() => navigation.goBack()} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        alwaysBounceVertical
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accentColor} />
        }
      >
        {loading && <ActivityIndicator color={accentColor} style={styles.spinner} />}

        {!loading && loadError && (
          <SectionCard>
            <View style={styles.message}>
              <Text style={styles.messageTitle}>
                {nothingLoaded ? "Couldn't load History" : "Couldn't refresh History"}
              </Text>
              <Text style={styles.messageDetail}>Check your connection and try again.</Text>
              <TouchableOpacity
                style={[styles.retryButton, { borderColor: accentColor }]}
                onPress={() => { setLoading(true); loadSessions(); }}
                accessibilityRole="button"
                accessibilityLabel="Try again"
              >
                <Text style={[styles.retryText, { color: accentColor }]}>Try again</Text>
              </TouchableOpacity>
            </View>
          </SectionCard>
        )}

        {!loading && !nothingLoaded && (
          <>
            <HistorySummary
              count={sessions.length}
              minutes={windowMinutes}
              period={historyLabel}
              prestiges={prestiges}
              lifetimeXP={lifetimeXP}
              accentColor={accentColor}
              exporting={exporting}
              onExport={isPro ? handleExportCsv : undefined}
            />

            {sessionGroups.length === 0 && (
              <SectionCard>
                <View style={styles.message}>
                  <Text style={styles.messageTitle}>Nothing in the {historyLabel}</Text>
                  <Text style={styles.messageDetail}>Finish a session and it lands here.</Text>
                </View>
              </SectionCard>
            )}

            {sessionGroups.slice(0, shownDays).map(group => (
              <HistoryDay
                key={group.key}
                group={group}
                expandedId={expandedId}
                onToggle={sessionId => setExpandedId(expandedId === sessionId ? null : sessionId)}
                onSaved={updateReflection}
                accentColor={accentColor}
              />
            ))}

            {sessionGroups.length > shownDays && (
              <TouchableOpacity
                style={styles.olderButton}
                onPress={() => setShownDays(count => count + DAYS_PER_PAGE)}
                accessibilityRole="button"
                accessibilityLabel="Show older sessions"
              >
                <Text style={styles.olderText}>Show older sessions</Text>
              </TouchableOpacity>
            )}

            {!isPro && (
              <TouchableOpacity onPress={() => navigation.navigate("Plan", { plan: "PRO" })} accessibilityRole="button">
                <SectionCard>
                  <View style={styles.proRow}>
                    <Text style={styles.proText}>PRO keeps {PLAN_LIMITS.historyDays.PRO} days and adds CSV export</Text>
                    <View style={[styles.proTag, { borderColor: accentColor }]}>
                      <Text style={[styles.proTagText, { color: accentColor }]}>PRO</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
                  </View>
                </SectionCard>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, paddingBottom: 40, gap: 12 },
  spinner: { marginTop: 40 },

  message:       { alignItems: "center", gap: 8, paddingVertical: 18 },
  messageTitle:  { color: COLORS.white, fontSize: 15, fontFamily: FONTS.bold, textAlign: "center" },
  messageDetail: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, textAlign: "center" },
  retryButton:   { marginTop: 8, minHeight: 44, justifyContent: "center", paddingHorizontal: 22, borderWidth: 1, borderRadius: RADIUS.small },
  retryText:     { fontSize: 13, fontFamily: FONTS.bold },

  olderButton: {
    minHeight:       44,
    alignItems:      "center",
    justifyContent:  "center",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.18)",
    borderRadius:    RADIUS.medium,
    backgroundColor: SURFACE.ceremony,
  },
  olderText: { color: COLORS.white, fontSize: 13, fontFamily: FONTS.semiBold },

  proRow:     { flexDirection: "row", alignItems: "center", gap: 12 },
  proText:    { flex: 1, color: COLORS.white, fontSize: 13, fontFamily: FONTS.regular, lineHeight: 19 },
  proTag:     { borderWidth: 1, borderRadius: RADIUS.small, paddingHorizontal: 8, paddingVertical: 3 },
  proTagText: { fontSize: 10, fontFamily: FONTS.monoBold, letterSpacing: 1 },
});
