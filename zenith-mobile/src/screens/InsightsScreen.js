import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, ActivityIndicator, SafeAreaView, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ScreenHeader from "../components/ScreenHeader";
import IconLabel from "../components/IconLabel";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import { formatDuration } from "../utils/formatDuration";
import { fetchInsights } from "../services/api";
import { PLAN_LIMITS } from "../constants/plans";

function formatHour(hour) {
  if (hour === null || hour === undefined) return "—";
  const period = hour < 12 ? "AM" : "PM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour} ${period}`;
}

// Chunks the days into 7-day columns (oldest-first), so the grid
// reads as consecutive weeks ending today — not aligned to calendar Sundays,
// which would need extra day-of-week bookkeeping this doesn't need to earn.
function chunkIntoWeeks(days) {
  const weeks = [];
  for (let index = 0; index < days.length; index += 7) {
    weeks.push(days.slice(index, index + 7));
  }
  return weeks;
}

// For a day with focus in it. Days without any get their own flat style, so an
// empty day is still a visible square on any theme instead of a faint accent tint.
function cellOpacity(minutes) {
  return Math.min(1, 0.35 + minutes / 120);
}

function formatMilestoneHours(minutes) {
  return `${Math.round(minutes / 60)}h`;
}

// This week vs last week, computed entirely from the heatmap array already
// fetched for the grid below — no separate query. Returns null when there's
// nothing meaningful to compare yet (under 2 weeks of history, or both weeks
// genuinely at zero), rather than showing a comparison against nothing.
function computeWeekTrend(heatmap) {
  if (!heatmap || heatmap.length < 14) return null;

  const thisWeek = heatmap.slice(-7).reduce((sum, day) => sum + day.focus_minutes, 0);
  const lastWeek = heatmap.slice(-14, -7).reduce((sum, day) => sum + day.focus_minutes, 0);

  if (thisWeek === 0 && lastWeek === 0) return null;
  // A jump from zero is a real, positive thing worth celebrating — but as a
  // percentage it's mathematically undefined (division by zero), so it gets
  // its own "New this week!" framing instead of a nonsensical "+Infinity%".
  if (lastWeek === 0) return { thisWeek, lastWeek, isNew: true };

  const percentChange = Math.round(((thisWeek - lastWeek) / lastWeek) * 100);
  return { thisWeek, lastWeek, percentChange, isNew: false };
}

// Visibility into the focus-time milestones system (backend/lib/economy.js),
// not the reward itself — the credits/loot are granted for free on every
// tier when a session crosses a threshold. This is just a record of when,
// same "deeper visibility into your own data" category as everything else
// on this PRO+ screen.
function FocusMilestones({ thresholds, claimed, totalFocusMinutes, accentColor }) {
  const claimedByMinutes = new Map(claimed.map(milestone => [milestone.minutes, milestone]));
  const sortedThresholds = Object.keys(thresholds).map(Number).sort((thresholdA, thresholdB) => thresholdA - thresholdB);

  return (
    <View style={styles.milestoneList}>
      {sortedThresholds.map(threshold => {
        const claimedRow = claimedByMinutes.get(threshold);
        const progress   = Math.min(100, (totalFocusMinutes / threshold) * 100);

        return (
          <View key={threshold} style={styles.milestoneRow}>
            <View style={styles.milestoneHeader}>
              <Text style={[styles.milestoneLabel, claimedRow && { color: accentColor }]}>
                {formatMilestoneHours(threshold)} focused
              </Text>
              <Text style={[styles.milestoneStatus, claimedRow && { color: accentColor }]}>
                {claimedRow ? "Earned" : `${formatMilestoneHours(Math.max(0, threshold - totalFocusMinutes))} to go`}
              </Text>
            </View>
            <View style={styles.milestoneTrack}>
              <View style={[styles.milestoneFill, { backgroundColor: accentColor, width: `${progress}%` }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

// The first stat on this screen that's a comparison rather than a snapshot
// or a list — everything else here (best hour, top skill, the heatmap
// itself) shows what happened, not whether it's trending up or down.
function WeekTrend({ trend, accentColor }) {
  if (!trend) return null;

  return (
    <View style={styles.trendRow}>
      <IconLabel icon="trending-up-outline" textStyle={styles.trendLabel}>THIS WEEK</IconLabel>
      <View style={styles.trendValueRow}>
        <Text style={[styles.trendValue, { color: accentColor }]}>{formatDuration(trend.thisWeek)}</Text>
        {trend.isNew ? (
          <Text style={styles.trendChangeNew}>New this week!</Text>
        ) : (
          <Text style={[styles.trendChange, trend.percentChange >= 0 ? styles.trendUp : styles.trendDown]}>
            {trend.percentChange >= 0 ? "▲" : "▼"} {Math.abs(trend.percentChange)}% vs last week
          </Text>
        )}
      </View>
    </View>
  );
}

// ELITE-only — the full ranked breakdown behind the PRO-visible "TOP SKILL"
// tile. Bar width is percent-of-total (not percent-of-max), so two bars'
// lengths are directly comparable as "share of this month's focus time."
// Each bar takes its skill's own color, the same one History and the session
// screen use; the theme accent is only the fallback for a name with no color.
// The percentages stay neutral so ten colored numbers don't compete with the bars.
function SkillBreakdown({ rows, accentColor }) {
  return (
    <View style={styles.breakdownList}>
      {rows.map((row) => {
        const skillColor = SKILL_COLORS[(row.name ?? "").toUpperCase()] || accentColor;
        return (
          <View key={row.name} style={styles.breakdownRow}>
            <View style={styles.breakdownHeader}>
              <Text style={styles.breakdownName} numberOfLines={1}>{row.name}</Text>
              <Text style={styles.breakdownPercent}>{row.percent}%</Text>
            </View>
            <View style={styles.breakdownTrack}>
              <View style={[styles.breakdownFill, { backgroundColor: skillColor, width: `${row.percent}%` }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

// "Your Locked in sessions tended to ..." — always worded as a tendency so far,
// never as a cause ("you focus better when") and never about the worst case.
function describePattern(pattern) {
  if (pattern.dimension === "time_of_day") {
    return `Your Locked in sessions tended to start in the ${pattern.label.toLowerCase()}`;
  }
  return `Your Locked in sessions tended to be ${pattern.label} sessions`;
}

const TALLY_GROUPS = [
  { key: "time_of_day", title: "TIME OF DAY" },
  { key: "skill",       title: "SKILL" },
  { key: "duration",    title: "SESSION LENGTH" },
];

// ELITE: the raw counts behind the patterns, biggest sample first, so it never
// ranks anyone's worst hour at them. A bar is how many of that bucket's sessions
// were Locked in; the faded ones are still too few sessions to read much into.
function PatternTallies({ full, minBucket, accentColor }) {
  return (
    <View style={styles.tallyList}>
      {TALLY_GROUPS.map(group => full[group.key]?.length > 0 && (
        <View key={group.key} style={styles.tallyGroup}>
          <Text style={styles.tileLabel}>{group.title}</Text>
          {full[group.key].map(bucket => (
            <View key={bucket.label} style={styles.breakdownRow}>
              <View style={styles.breakdownHeader}>
                <Text style={styles.breakdownName} numberOfLines={1}>{bucket.label}</Text>
                <Text style={styles.tallyCount}>{bucket.locked_in} of {bucket.n} Locked in</Text>
              </View>
              <View style={styles.breakdownTrack}>
                <View
                  style={[
                    styles.breakdownFill,
                    {
                      backgroundColor: accentColor,
                      width:           `${(bucket.locked_in / bucket.n) * 100}%`,
                      opacity:         bucket.n < minBucket ? 0.4 : 1,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      ))}
      <Text style={styles.patternMeta}>Faded bars are still fewer than {minBucket} sessions.</Text>
    </View>
  );
}

// Rendered from whatever the server sent, and nothing at all if it sent nothing
// usable (an older backend, or the server skipping it after an error).
function PatternsSection({ patterns, isElite, accentColor }) {
  if (!patterns || typeof patterns !== "object") return null;

  const rated    = patterns.rated_sessions ?? 0;
  const needed   = patterns.min_needed ?? 10;
  const headline = Array.isArray(patterns.headline) ? patterns.headline : [];

  return (
    <View style={styles.patternsSection}>
      <IconLabel icon="bulb-outline" textStyle={styles.tileLabel}>PATTERNS</IconLabel>

      {!patterns.ready ? (
        <View style={styles.patternCard}>
          <Text style={styles.patternText}>
            Rate a few more sessions and patterns in how they feel will start to show
          </Text>
          <View style={styles.milestoneTrack}>
            <View style={[styles.milestoneFill, { backgroundColor: accentColor, width: `${Math.min(100, (rated / needed) * 100)}%` }]} />
          </View>
          <Text style={styles.patternMeta}>{Math.min(rated, needed)} of {needed} rated sessions</Text>
        </View>
      ) : headline.length === 0 ? (
        <View style={styles.patternCard}>
          <Text style={styles.patternText}>No clear pattern yet, which is normal</Text>
          <Text style={styles.patternMeta}>Keep rating and it will sharpen. {rated} rated sessions so far.</Text>
        </View>
      ) : (
        headline.map(pattern => (
          <View key={pattern.dimension} style={styles.patternCard}>
            <Text style={styles.patternText}>{describePattern(pattern)}</Text>
            <Text style={[styles.patternMeta, { color: accentColor }]}>
              {pattern.locked_in} of {pattern.n} Locked in there, {pattern.rest_locked_in} of {pattern.rest_n} elsewhere, so far
            </Text>
          </View>
        ))
      )}

      {patterns.ready && isElite && patterns.full && (
        <PatternTallies full={patterns.full} minBucket={patterns.min_bucket ?? 5} accentColor={accentColor} />
      )}

      {patterns.ready && !isElite && (
        <View style={[styles.eliteTease, { borderColor: accentColor + "33" }]}>
          <Text style={styles.eliteTeaseText}>
            See every time of day, skill and session length, tallied
          </Text>
          <View style={[styles.eliteTag, { borderColor: accentColor + "55" }]}>
            <Text style={[styles.eliteTagText, { color: accentColor }]}>ELITE</Text>
          </View>
        </View>
      )}
    </View>
  );
}

function HeatmapGrid({ heatmap, accentColor }) {
  const weeks = chunkIntoWeeks(heatmap);
  const scrollRef = useRef(null);

  return (
    // Starts on the newest week, so recent days are in view even when the grid is wider
    // than the screen. A grid narrower than the screen sits in the middle.
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.heatmapScroll}
      onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
    >
      <View style={styles.heatmapRow}>
        {weeks.map((week, weekIndex) => (
          <View key={weekIndex} style={styles.heatmapColumn}>
            {week.map((day, dayIndex) => (
              <View
                key={dayIndex}
                style={[
                  styles.heatmapCell,
                  day.focus_minutes > 0
                    ? { backgroundColor: accentColor, opacity: cellOpacity(day.focus_minutes) }
                    : styles.heatmapCellEmpty,
                ]}
              />
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export default function InsightsScreen({ navigation }) {
  const { user, refreshToken, planPending } = useUser() || {};
  const { accentColor } = useTheme() || {};
  const activeAccentColor = accentColor || COLORS.accent;
  const isProPlus = (user?.account_tier ?? 0) >= 1;
  const isElite   = (user?.account_tier ?? 0) >= 2;

  const [insights,   setInsights]   = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError,  setLoadError]  = useState(false);

  const load = useCallback(async () => {
    try {
      await refreshToken();
      const response = await fetchInsights();
      setInsights(response.data);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshToken]);

  // planPending turns false when the server catches up with a plan just bought, and a load
  // that was refused before then is tried again.
  useEffect(() => {
    if (!isProPlus) { setLoading(false); return; }
    load();
  }, [isProPlus, planPending, load]);

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const weekTrend = computeWeekTrend(insights?.heatmap);

  if (!isProPlus) {
    return (
      <SafeAreaView style={styles.root}>
        <ScreenHeader title="Insights" onBack={() => navigation.goBack()} />
        <View style={styles.upgradeState}>
          <Text style={styles.upgradeTitle}>Insights is a PRO+ feature</Text>
          <Text style={styles.upgradeDetail}>
            See your best focus hour, your top skill this month, a {PLAN_LIMITS.insightsDays.PRO}-day activity heatmap, and how your sessions tend to feel.
          </Text>
          <TouchableOpacity
            style={[styles.upgradeButton, { borderColor: activeAccentColor }]}
            onPress={() => navigation.navigate("Settings")}
            accessibilityRole="button"
            accessibilityLabel="Upgrade"
          >
            <Text style={[styles.upgradeButtonText, { color: activeAccentColor }]}>Upgrade</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <ScreenHeader title="Insights" onBack={() => navigation.goBack()} />
        <ActivityIndicator color={activeAccentColor} style={styles.spinner} />
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.root}>
        <ScreenHeader title="Insights" onBack={() => navigation.goBack()} />
        <View style={styles.upgradeState}>
          <Ionicons name="analytics-outline" size={32} color="rgba(255,255,255,0.2)" style={styles.errorIcon} />
          <Text style={styles.upgradeTitle}>Couldn't load Insights</Text>
          <Text style={styles.upgradeDetail}>Check your connection and try again</Text>
          <TouchableOpacity
            style={[styles.upgradeButton, { borderColor: activeAccentColor + "55" }]}
            onPress={() => { setLoading(true); load(); }}
            accessibilityRole="button"
            accessibilityLabel="Try again"
          >
            <Text style={[styles.upgradeButtonText, { color: activeAccentColor }]}>Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Insights" subtitle={`Last ${isElite ? PLAN_LIMITS.insightsDays.ELITE : PLAN_LIMITS.insightsDays.PRO} days`} onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={activeAccentColor} />}
      >
        <View style={styles.tileRow}>
          <View style={styles.tile}>
            <IconLabel icon="time-outline" textStyle={styles.tileLabel}>BEST HOUR</IconLabel>
            <Text style={[styles.tileValue, { color: activeAccentColor }]}>
              {formatHour(insights?.best_hour)}
            </Text>
          </View>
          <View style={styles.tile}>
            <IconLabel icon="ribbon-outline" textStyle={styles.tileLabel}>TOP SKILL</IconLabel>
            <Text style={[styles.tileValue, { color: activeAccentColor }]} numberOfLines={1}>
              {insights?.top_skill_this_month ?? "—"}
            </Text>
          </View>
        </View>

        {isElite && <WeekTrend trend={weekTrend} accentColor={activeAccentColor} />}

        <PatternsSection patterns={insights?.reflection_patterns} isElite={isElite} accentColor={activeAccentColor} />

        {isElite ? (
          insights?.skill_breakdown?.length > 0 && (
            <View style={styles.breakdownSection}>
              <IconLabel icon="bar-chart-outline" textStyle={styles.tileLabel}>SKILL BREAKDOWN</IconLabel>
              <SkillBreakdown rows={insights.skill_breakdown} accentColor={activeAccentColor} />
            </View>
          )
        ) : (
          <View style={[styles.eliteTease, { borderColor: activeAccentColor + "33" }]}>
            <Text style={styles.eliteTeaseText}>
              See a full ranked breakdown of every skill you've focused on this month
            </Text>
            <View style={[styles.eliteTag, { borderColor: activeAccentColor + "55" }]}>
              <Text style={[styles.eliteTagText, { color: activeAccentColor }]}>ELITE</Text>
            </View>
          </View>
        )}

        <View style={styles.heatmapSection}>
          <Text style={[styles.activeDaysValue, { color: activeAccentColor }]}>
            {(insights?.heatmap ?? []).filter(day => day.focus_minutes > 0).length}
          </Text>
          <Text style={styles.activeDaysLabel}>Days active</Text>
          <HeatmapGrid heatmap={insights?.heatmap ?? []} accentColor={activeAccentColor} />
        </View>

        {insights?.focus_milestone_thresholds && (
          <View style={styles.milestoneSection}>
            <IconLabel icon="flag-outline" textStyle={styles.tileLabel}>FOCUS MILESTONES</IconLabel>
            <FocusMilestones
              thresholds={insights.focus_milestone_thresholds}
              claimed={insights.focus_milestones ?? []}
              totalFocusMinutes={insights.total_focus_minutes ?? 0}
              accentColor={activeAccentColor}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, paddingBottom: 40, gap: 20 },
  spinner: { marginTop: 40 },

  tileRow: { flexDirection: "row", gap: 12 },
  tile: {
    flex:             1,
    backgroundColor:  SURFACE.card,
    borderWidth:      1,
    borderColor:      SURFACE.cardBorder,
    borderRadius:     RADIUS.medium,
    padding:          14,
    gap:              6,
  },
  tileLabel: {
    color:         "rgba(255,255,255,0.55)",
    fontSize: 11,
    fontFamily:    FONTS.monoBold,
    letterSpacing: 1,
  },
  tileValue: { fontSize: 18, fontFamily: FONTS.bold },

  trendRow: {
    backgroundColor:  SURFACE.card,
    borderWidth:      1,
    borderColor:      SURFACE.cardBorder,
    borderRadius:     RADIUS.medium,
    padding:          14,
    gap:              6,
  },
  trendLabel: {
    color:         "rgba(255,255,255,0.55)",
    fontSize: 11,
    fontFamily:    FONTS.monoBold,
    letterSpacing: 1,
  },
  trendValueRow: { flexDirection: "row", alignItems: "baseline", gap: 10, flexWrap: "wrap" },
  trendValue:    { fontSize: 18, fontFamily: FONTS.bold },
  trendChange:   { fontSize: 13, fontFamily: FONTS.semiBold },
  trendUp:       { color: COLORS.green },
  trendDown:     { color: "rgba(255,255,255,0.5)" },
  trendChangeNew: { fontSize: 13, fontFamily: FONTS.semiBold, color: COLORS.green },

  breakdownSection: { gap: 10 },
  breakdownList:    { gap: 12 },
  breakdownRow:     { gap: 6 },
  breakdownHeader:  { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  breakdownName:    { color: COLORS.text, fontSize: 13, fontFamily: FONTS.semiBold, flexShrink: 1 },
  breakdownPercent: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.bold },
  breakdownTrack: {
    height:           6,
    borderRadius:     3,
    backgroundColor:  "rgba(255,255,255,0.08)",
    overflow:         "hidden",
  },
  breakdownFill: { height: "100%", borderRadius: 3 },

  eliteTease: {
    flexDirection:    "row",
    alignItems:       "center",
    justifyContent:   "space-between",
    gap:              12,
    backgroundColor:  SURFACE.card,
    borderWidth:      1,
    borderRadius:     RADIUS.medium,
    padding:          14,
  },
  eliteTeaseText: { flex: 1, color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, lineHeight: 17 },
  eliteTag: { borderWidth: 1, borderRadius: RADIUS.small, paddingHorizontal: 8, paddingVertical: 3 },
  eliteTagText: { fontSize: 10, fontFamily: FONTS.monoBold, letterSpacing: 1 },

  patternsSection: { gap: 10 },
  patternCard: {
    backgroundColor:  SURFACE.card,
    borderWidth:      1,
    borderColor:      SURFACE.cardBorder,
    borderRadius:     RADIUS.medium,
    padding:          14,
    gap:              8,
  },
  patternText: { color: COLORS.text, fontSize: 14, fontFamily: FONTS.semiBold, lineHeight: 20 },
  patternMeta: { color: "rgba(255,255,255,0.5)", fontSize: 12, fontFamily: FONTS.regular, lineHeight: 17 },
  tallyList:   { gap: 16 },
  tallyGroup:  { gap: 10 },
  tallyCount:  { color: "rgba(255,255,255,0.5)", fontSize: 12, fontFamily: FONTS.monoBold },

  heatmapSection:  { alignItems: "center", gap: 4 },
  activeDaysValue: { fontSize: 40, fontFamily: FONTS.bold },
  activeDaysLabel: {
    color:      "rgba(255,255,255,0.55)",
    fontSize:   12,
    fontFamily: FONTS.regular,
    marginBottom: 14,
  },
  heatmapScroll: { flexGrow: 1, justifyContent: "center" },
  heatmapRow:    { flexDirection: "row", gap: 4 },
  heatmapColumn: { gap: 4 },
  heatmapCell:   { width: 16, height: 16, borderRadius: 4 },
  heatmapCellEmpty: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.12)",
  },

  milestoneSection: { gap: 10 },
  milestoneList:    { gap: 14 },
  milestoneRow:     { gap: 6 },
  milestoneHeader:  { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  milestoneLabel:   { color: COLORS.text, fontSize: 13, fontFamily: FONTS.semiBold },
  milestoneStatus:  { color: "rgba(255,255,255,0.55)", fontSize: 12, fontFamily: FONTS.regular },
  milestoneTrack: {
    height:           6,
    borderRadius:     3,
    backgroundColor:  "rgba(255,255,255,0.08)",
    overflow:         "hidden",
  },
  milestoneFill: { height: "100%", borderRadius: 3 },

  upgradeState: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 32 },
  errorIcon:    { marginBottom: 4 },
  upgradeTitle: { color: COLORS.text, fontSize: 16, fontFamily: FONTS.bold, textAlign: "center" },
  upgradeDetail: {
    color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular,
    textAlign: "center", lineHeight: 19,
  },
  upgradeButton: {
    marginTop: 12, borderWidth: 1, borderRadius: RADIUS.small,
    paddingHorizontal: 24, paddingVertical: 10,
  },
  upgradeButtonText: { fontSize: 14, fontFamily: FONTS.semiBold },
});
