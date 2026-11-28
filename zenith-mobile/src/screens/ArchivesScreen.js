import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, ScrollView, StyleSheet,
  SafeAreaView, ActivityIndicator, RefreshControl, TouchableOpacity, Alert,
} from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import ScreenHeader from "../components/ScreenHeader";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import SkillIcon from "../components/SkillIcon";
import ReflectionRow, { REFLECTION_LEVELS } from "../components/ReflectionRow";
import IconLabel from "../components/IconLabel";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import { formatDuration } from "../utils/formatDuration";
import { fetchSummitHistory, exportSessionsCsv } from "../services/api";
import { PLAN_LIMITS } from "../constants/plans";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ACTIVITY_CHART_DAYS = 7;
// A year of sessions is too many rows to draw at once, so older days wait for a tap.
const DAYS_PER_PAGE = 30;
const PLAN_NAMES = ["FREE", "PRO", "ELITE"];
const HISTORY_LABELS = {
  FREE:  `Last ${PLAN_LIMITS.historyDays.FREE} days`,
  PRO:   `Last ${PLAN_LIMITS.historyDays.PRO} days`,
  ELITE: "Last 12 months",
};

function startOfDay(value) {
  const dayStart = new Date(value);
  dayStart.setHours(0, 0, 0, 0);
  return dayStart;
}

function buildWeeklyActivity(sessions) {
  const today = startOfDay(new Date());
  const days  = [];

  for (let dayOffset = ACTIVITY_CHART_DAYS - 1; dayOffset >= 0; dayOffset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - dayOffset);
    days.push({ key: date.toDateString(), label: WEEKDAY_LABELS[date.getDay()], minutes: 0 });
  }

  const daysByKey = new Map(days.map(day => [day.key, day]));
  sessions.forEach(session => {
    if (!session.completed_at) return;
    const day = daysByKey.get(startOfDay(session.completed_at).toDateString());
    if (day) day.minutes += Number(session.minutes) || 0;
  });

  return days;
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

function SectionLabel({ text, detail = null, icon }) {
  return (
    <View style={styles.sectionHeader}>
      <IconLabel icon={icon} textStyle={styles.sectionLabel}>{text}</IconLabel>
      {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
    </View>
  );
}

function StatGrid({ tiles, accentColor }) {
  return (
    <View style={styles.statGrid}>
      {tiles.map(tile => (
        <View key={tile.label} style={styles.statTile}>
          <Text style={[styles.statValue, { color: tile.color ?? accentColor }]} numberOfLines={1}>
            {tile.value}
          </Text>
          <Text style={styles.statLabel}>{tile.label}</Text>
        </View>
      ))}
    </View>
  );
}

// What belongs to the whole account rather than the time window shown above it:
// lifetime XP, and every skill that has been prestiged and how many times, in the
// same gold ✦ the Dashboard's skill cards use, so the mark reads as one thing across
// the app. Lifetime XP used to sit in the Performance grid, under a label like
// "Last 6 months", which made it look like it was counting only that window.
function AllTimeSummary({ skills, lifetimeXP, accentColor }) {
  const prestiged = skills
    .filter(skill => (skill.prestige_level ?? 0) > 0)
    .sort((first, second) => second.prestige_level - first.prestige_level);
  const total = prestiged.reduce((sum, skill) => sum + skill.prestige_level, 0);
  if (total === 0 && lifetimeXP === 0) return null;

  const lifetimeText = lifetimeXP.toLocaleString();

  return (
    <>
      <SectionLabel icon="infinite-outline" text="All time" />

      {total === 0 ? (
        <StatGrid accentColor={accentColor} tiles={[{ label: "Lifetime XP", value: lifetimeText }]} />
      ) : (
        <View
          style={styles.prestigeCard}
          accessible
          accessibilityLabel={`${total} ${total === 1 ? "prestige" : "prestiges"} earned across ${prestiged.length} ${prestiged.length === 1 ? "skill" : "skills"}. ${lifetimeText} lifetime XP`}
        >
          <Text style={styles.prestigeTotal}>✦ {total}</Text>
          <View style={styles.prestigeBody}>
            <Text style={styles.prestigeCaption}>{total === 1 ? "PRESTIGE" : "PRESTIGES"} EARNED</Text>
            <View style={styles.prestigeSkills}>
              {prestiged.map(skill => {
                const skillKey = (skill.skill_name ?? "").toUpperCase();
                const color    = SKILL_COLORS[skillKey] || accentColor;
                return (
                  <View key={skill.skill_name} style={styles.prestigeSkill}>
                    <SkillIcon skill={skillKey} size={11} color={color} />
                    <Text style={[styles.prestigeSkillText, { color }]}>
                      {skill.skill_name} ✦{skill.prestige_level}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
          <View style={styles.lifetime}>
            <Text style={styles.lifetimeValue}>{lifetimeText}</Text>
            <Text style={styles.lifetimeLabel}>Lifetime XP</Text>
          </View>
        </View>
      )}
    </>
  );
}

function WeeklyActivityChart({ days, accentColor }) {
  const peakMinutes = Math.max(...days.map(day => day.minutes), 1);
  const todayKey    = startOfDay(new Date()).toDateString();

  return (
    <View style={styles.chartCard}>
      <View style={styles.chartPlot}>
        {days.map(day => {
          const isToday   = day.key === todayKey;
          const hasData   = day.minutes > 0;
          const barHeight = hasData ? Math.max((day.minutes / peakMinutes) * 100, 6) : 2;

          return (
            <View key={day.key} style={styles.chartColumn}>
              <Text style={[styles.chartValue, !hasData && styles.chartValueEmpty]}>
                {hasData ? `${day.minutes}m` : ""}
              </Text>
              <View style={styles.chartBarSlot}>
                <View
                  style={[
                    styles.chartBar,
                    {
                      height:          `${barHeight}%`,
                      backgroundColor: hasData ? accentColor : "rgba(255,255,255,0.1)",
                      opacity:         hasData && !isToday ? 0.65 : 1,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.chartDay, isToday && { color: accentColor }]}>{day.label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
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
        .then(response => setSessions(Array.isArray(response.data) ? response.data : []))
        .catch(() => setSessions([]))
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

  const skills        = user?.mastery ?? [];
  const lifetimeXP    = user?.total_xp ?? 0;

  const windowMinutes = sessions.reduce((total, session) => total + (Number(session.minutes) || 0), 0);

  const activeDayKeys = new Set(
    sessions.filter(session => session.completed_at)
            .map(session => startOfDay(session.completed_at).toDateString()),
  );
  const activeDayCount   = activeDayKeys.size;
  const minutesPerActive = activeDayCount > 0 ? Math.round(windowMinutes / activeDayCount) : 0;

  const weeklyActivity = buildWeeklyActivity(sessions);
  const sessionGroups  = groupSessionsByDay(sessions);
  const weeklyMinutes  = weeklyActivity.reduce((total, day) => total + day.minutes, 0);

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="History" subtitle={historyLabel} onBack={() => navigation.goBack()}>
        {isPro && (
          <TouchableOpacity
            style={[styles.exportButton, { borderColor: accentColor + "55" }, exporting && { opacity: 0.5 }]}
            onPress={handleExportCsv}
            disabled={exporting}
          >
            <Text style={[styles.exportButtonText, { color: accentColor }]}>
              {exporting ? "Exporting…" : "Export CSV"}
            </Text>
          </TouchableOpacity>
        )}
      </ScreenHeader>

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

        <SectionLabel icon="calendar-outline" text="This week" detail={`${formatDuration(weeklyMinutes)} focused`} />
        {loading ? (
          <ActivityIndicator color={accentColor} style={styles.sectionSpinner} />
        ) : (
          <WeeklyActivityChart days={weeklyActivity} accentColor={accentColor} />
        )}

        <SectionLabel icon="speedometer-outline" text="Performance" detail={historyLabel} />
        {loading ? (
          <ActivityIndicator color={accentColor} style={styles.sectionSpinner} />
        ) : sessions.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>◌</Text>
            <Text style={styles.emptyTitle}>No sessions yet</Text>
            <Text style={styles.emptyDetail}>Complete your first session to start tracking your stats.</Text>
          </View>
        ) : (
          <StatGrid
            accentColor={accentColor}
            tiles={[
              { label: "Sessions",         value: String(sessions.length) },
              { label: "Time focused",     value: formatDuration(windowMinutes) },
              { label: "Avg / active day", value: formatDuration(minutesPerActive) },
            ]}
          />
        )}
        <AllTimeSummary skills={skills} lifetimeXP={lifetimeXP} accentColor={accentColor} />

        <SectionLabel icon="list-outline" text="Sessions" detail={historyLabel} />
        {loading ? (
          <ActivityIndicator color={accentColor} style={styles.sectionSpinner} />
        ) : sessionGroups.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>◌</Text>
            <Text style={styles.emptyTitle}>No sessions yet</Text>
            <Text style={styles.emptyDetail}>
              Finished sessions from {historyLabel.toLowerCase()} will appear here.
            </Text>
          </View>
        ) : (
          sessionGroups.slice(0, shownDays).map(group => (
            <View key={group.key} style={styles.dayGroup}>
              <View style={styles.dayHeader}>
                <Text style={styles.dayLabel}>{group.label}</Text>
                <Text style={styles.dayTotal}>
                  {group.sessions.length} · {formatDuration(group.totalMinutes)}
                </Text>
              </View>

              <View style={styles.dayCard}>
                {group.sessions.map((session, sessionIndex) => {
                  const skillKey   = (session.skill_name ?? "").toUpperCase();
                  const skillColor = SKILL_COLORS[skillKey] || accentColor;
                  const isExpanded = expandedId === session.id;
                  const feeling    = REFLECTION_LEVELS.find(level => level.rating === session.reflection_rating);

                  return (
                    <View
                      key={session.id ?? `${group.key}-${sessionIndex}`}
                      style={sessionIndex > 0 && styles.sessionRowDivided}
                    >
                      <TouchableOpacity
                        style={styles.sessionRow}
                        onPress={() => setExpandedId(isExpanded ? null : session.id)}
                        disabled={session.id == null}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={`${session.title}, how it went`}
                        accessibilityState={{ expanded: isExpanded }}
                      >
                        <SkillIcon
                          skill={skillKey}
                          size={14}
                          color={skillColor}
                          style={styles.sessionIcon}
                        />
                        <View style={styles.sessionBody}>
                          <Text style={styles.sessionTitle} numberOfLines={1}>{session.title}</Text>
                          <View style={styles.sessionMeta}>
                            <Text style={[styles.sessionSkill, { color: skillColor }]}>
                              {session.skill_name || "Session"}
                            </Text>
                            {feeling && <Text style={styles.sessionFeeling}>· {feeling.label}</Text>}
                          </View>
                        </View>
                        <Text style={styles.sessionDuration}>{formatDuration(session.minutes)}</Text>
                      </TouchableOpacity>

                      {isExpanded && (
                        <View style={styles.reflectionPanel}>
                          <ReflectionRow
                            taskId={session.id}
                            skillColor={skillColor}
                            initialRating={session.reflection_rating ?? null}
                            initialNote={session.reflection_note ?? ""}
                            onSaved={changes => updateReflection(session.id, changes)}
                          />
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          ))
        )}

        {!loading && sessionGroups.length > shownDays && (
          <TouchableOpacity
            style={[styles.olderButton, { borderColor: accentColor + "55" }]}
            onPress={() => setShownDays(count => count + DAYS_PER_PAGE)}
            accessibilityRole="button"
            accessibilityLabel="Show older sessions"
          >
            <Text style={[styles.olderButtonText, { color: accentColor }]}>Show older sessions</Text>
          </TouchableOpacity>
        )}

        {!isPro && (
          <View style={styles.upgradeNotice}>
            <Text style={styles.upgradeNoticeText}>
              PRO unlocks {PLAN_LIMITS.historyDays.PRO} days of history and CSV export.
              ELITE unlocks a full year of history and an instant streak shield replenish.
            </Text>
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, paddingBottom: 40, gap: 10 },

  exportButton: {
    borderWidth:       1,
    borderRadius:      RADIUS.small,
    paddingHorizontal: 12,
    paddingVertical:   6,
  },
  exportButtonText: { fontSize: 11, fontFamily: FONTS.monoBold, letterSpacing: 1 },

  sectionHeader: {
    flexDirection:  "row",
    alignItems:     "baseline",
    justifyContent: "space-between",
    gap:            8,
    marginTop:      8,
  },
  sectionLabel: {
    color:         COLORS.textMuted,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: "uppercase",
    fontFamily:    FONTS.bold,
  },
  sectionDetail:  { color: "rgba(255,255,255,0.55)", fontSize: 11, fontFamily: FONTS.regular },
  sectionSpinner: { marginVertical: 16 },

  chartCard: {
    backgroundColor: SURFACE.card,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.medium,
    padding:         14,
  },
  chartPlot: {
    flexDirection:  "row",
    alignItems:     "flex-end",
    justifyContent: "space-between",
    gap:            6,
  },
  chartColumn:  { flex: 1, alignItems: "center", gap: 5 },
  chartValue: {
    color:      "rgba(255,255,255,0.5)",
    fontSize:   9,
    fontFamily: FONTS.monoBold,
    height:     12,
  },
  chartValueEmpty: { color: "transparent" },
  chartBarSlot: {
    height:        76,
    width:         "100%",
    justifyContent: "flex-end",
    alignItems:    "center",
  },
  chartBar: { width: "62%", borderRadius: 3, minHeight: 2 },
  chartDay: {
    color:         "rgba(255,255,255,0.55)",
    fontSize: 11,
    fontFamily:    FONTS.semiBold,
    letterSpacing: 0.3,
  },

  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statTile: {
    flexGrow:        1,
    flexBasis:       "46%",
    backgroundColor: SURFACE.card,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.medium,
    padding:         14,
    gap:             4,
  },
  statValue: { fontSize: 21, fontFamily: FONTS.bold },
  statLabel: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.regular },

  prestigeCard: {
    flexDirection:   "row",
    alignItems:      "center",
    gap:             14,
    backgroundColor: SURFACE.card,
    borderWidth:     1,
    borderColor:     COLORS.gold + "40",
    borderRadius:    RADIUS.medium,
    padding:         14,
  },
  prestigeTotal:     { color: COLORS.gold, fontSize: 22, fontFamily: FONTS.monoBold },
  prestigeBody:      { flex: 1, gap: 8 },
  prestigeCaption:   { color: COLORS.textMuted, fontSize: 11, letterSpacing: 1.5, fontFamily: FONTS.monoBold },
  prestigeSkills:    { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  prestigeSkill: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               5,
    backgroundColor:   "rgba(255,255,255,0.05)",
    borderRadius:      6,
    paddingHorizontal: 8,
    paddingVertical:   4,
  },
  prestigeSkillText: { fontSize: 11, fontFamily: FONTS.semiBold },
  lifetime:      { alignItems: "flex-end", gap: 2 },
  lifetimeValue: { color: COLORS.text, fontSize: 15, fontFamily: FONTS.monoBold },
  lifetimeLabel: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.regular },

  dayGroup:  { gap: 6, marginTop: 4 },
  dayHeader: {
    flexDirection:  "row",
    alignItems:     "baseline",
    justifyContent: "space-between",
  },
  dayLabel: { color: COLORS.text, fontSize: 13, fontFamily: FONTS.semiBold },
  dayTotal: { color: "rgba(255,255,255,0.55)", fontSize: 11, fontFamily: FONTS.monoBold },
  dayCard: {
    backgroundColor: SURFACE.card,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.medium,
    overflow:        "hidden",
  },

  sessionRow: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               10,
    paddingHorizontal: 14,
    paddingVertical:   11,
  },
  sessionRowDivided: { borderTopWidth: 1, borderTopColor: SURFACE.inset },
  sessionIcon:       { width: 18, textAlign: "center" },
  sessionBody:       { flex: 1, gap: 2 },
  sessionTitle:      { color: COLORS.text, fontSize: 13, fontFamily: FONTS.semiBold },
  sessionMeta:       { flexDirection: "row", alignItems: "center", gap: 5 },
  sessionSkill:      { fontSize: 11, fontFamily: FONTS.regular },
  sessionFeeling:    { fontSize: 11, fontFamily: FONTS.regular, color: COLORS.textMuted },
  reflectionPanel:   { paddingHorizontal: 14, paddingBottom: 14 },
  sessionDuration: {
    color:      COLORS.textMuted,
    fontSize:   12,
    fontFamily: FONTS.monoBold,
    flexShrink: 0,
  },

  emptyState:  { alignItems: "center", paddingVertical: 32, gap: 6 },
  emptyIcon:   { color: COLORS.textMuted, fontSize: 28, marginBottom: 2 },
  emptyTitle:  { color: COLORS.text, fontSize: 14, fontFamily: FONTS.semiBold },
  emptyDetail: {
    color:      COLORS.textMuted,
    fontSize:   12,
    fontFamily: FONTS.regular,
    textAlign:  "center",
    paddingHorizontal: 24,
  },

  olderButton: {
    height:         44,
    alignItems:     "center",
    justifyContent: "center",
    borderWidth:    1,
    borderRadius:   RADIUS.medium,
    marginTop:      4,
  },
  olderButtonText: { fontSize: 13, fontFamily: FONTS.semiBold },

  upgradeNotice: {
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.medium,
    padding:         14,
    marginTop:       10,
  },
  upgradeNoticeText: {
    color:      "rgba(255,255,255,0.55)",
    fontSize:   12,
    fontFamily: FONTS.regular,
    lineHeight: 18,
    textAlign:  "center",
  },
});
