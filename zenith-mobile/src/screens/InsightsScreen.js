import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, ActivityIndicator, SafeAreaView, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ScreenHeader from "../components/ScreenHeader";
import SectionCard from "../components/SectionCard";
import ActivityCard from "../components/ActivityCard";
import MilestoneTrack from "../components/MilestoneTrack";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING } from "../constants/layout";
import { fetchInsights } from "../services/api";
import { PLAN_LIMITS } from "../constants/plans";

function formatHour(hour) {
  if (hour === null || hour === undefined) return "—";
  const period = hour < 12 ? "AM" : "PM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour} ${period}`;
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
          <Text style={styles.tallyTitle}>{group.title}</Text>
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
function PatternsCard({ patterns, isElite, accentColor }) {
  const [showCounts, setShowCounts] = useState(false);
  if (!patterns || typeof patterns !== "object") return null;

  const rated    = patterns.rated_sessions ?? 0;
  const needed   = patterns.min_needed ?? 10;
  const headline = Array.isArray(patterns.headline) ? patterns.headline : [];

  return (
    <SectionCard title="How sessions feel" detail="last 90 days">
      {!patterns.ready ? (
        <>
          <Text style={styles.patternText}>
            Rate a few more sessions and patterns in how they feel will start to show
          </Text>
          <View style={styles.breakdownTrack}>
            <View style={[styles.breakdownFill, { backgroundColor: accentColor, width: `${Math.min(100, (rated / needed) * 100)}%` }]} />
          </View>
          <Text style={styles.patternMeta}>{Math.min(rated, needed)} of {needed} rated sessions</Text>
        </>
      ) : headline.length === 0 ? (
        <>
          <Text style={styles.patternText}>No clear pattern yet, which is normal</Text>
          <Text style={styles.patternMeta}>Keep rating and it will sharpen. {rated} rated sessions so far.</Text>
        </>
      ) : (
        headline.map((pattern, index) => (
          <View key={pattern.dimension} style={[styles.pattern, index > 0 && styles.divided]}>
            <Text style={styles.patternText}>{describePattern(pattern)}</Text>
            <Text style={styles.patternMeta}>
              {pattern.locked_in} of {pattern.n} Locked in there, {pattern.rest_locked_in} of {pattern.rest_n} elsewhere, so far
            </Text>
          </View>
        ))
      )}

      {patterns.ready && isElite && patterns.full && (
        <>
          <TouchableOpacity
            style={[styles.countsRow, styles.divided]}
            onPress={() => setShowCounts(shown => !shown)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showCounts }}
          >
            <Text style={styles.countsText}>{showCounts ? "Hide the counts" : "See all counts"}</Text>
            <Ionicons name={showCounts ? "chevron-up" : "chevron-down"} size={16} color={COLORS.textMuted} />
          </TouchableOpacity>
          {showCounts && (
            <PatternTallies full={patterns.full} minBucket={patterns.min_bucket ?? 5} accentColor={accentColor} />
          )}
        </>
      )}
    </SectionCard>
  );
}

function Fact({ title, value, period }) {
  return (
    <View style={styles.fact} accessible>
      <Text style={styles.factLabel}>{title}</Text>
      <Text style={styles.factValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.factLabel}>{period}</Text>
    </View>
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
            See when you usually start, your top skill this month, a {PLAN_LIMITS.insightsDays.PRO}-day activity calendar, and how your sessions tend to feel.
          </Text>
          <TouchableOpacity
            style={[styles.upgradeButton, { borderColor: activeAccentColor }]}
            onPress={() => navigation.navigate("Plan", { plan: "PRO" })}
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

  const usualStart = insights?.usual_start_hour;
  const hasUsualStart = usualStart !== null && usualStart !== undefined;

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Insights" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={activeAccentColor} />}
      >
        <ActivityCard
          heatmap={insights?.heatmap ?? []}
          isElite={isElite}
          days={isElite ? PLAN_LIMITS.insightsDays.ELITE : PLAN_LIMITS.insightsDays.PRO}
          trend={isElite ? weekTrend : null}
          accentColor={activeAccentColor}
        />

        <SectionCard>
          <View style={styles.factRow}>
            <Fact
              title="You usually start"
              value={hasUsualStart ? formatHour(usualStart) : "—"}
              period={hasUsualStart ? "all time" : "after 5 sessions"}
            />
            <View style={styles.factDivider} />
            <Fact title="Top skill" value={insights?.top_skill_this_month ?? "—"} period="this month" />
          </View>
        </SectionCard>

        <PatternsCard patterns={insights?.reflection_patterns} isElite={isElite} accentColor={activeAccentColor} />

        {isElite && insights?.skill_breakdown?.length > 0 && (
          <SectionCard title="Skills" detail="this month">
            <SkillBreakdown rows={insights.skill_breakdown} accentColor={activeAccentColor} />
          </SectionCard>
        )}

        {insights?.focus_milestone_thresholds && (
          <MilestoneTrack
            thresholds={insights.focus_milestone_thresholds}
            claimed={insights.focus_milestones ?? []}
            totalFocusMinutes={insights.total_focus_minutes ?? 0}
            accentColor={activeAccentColor}
          />
        )}

        {!isElite && (
          <TouchableOpacity onPress={() => navigation.navigate("Plan", { plan: "ELITE" })} accessibilityRole="button">
            <SectionCard>
              <View style={styles.eliteRow}>
                <Text style={styles.eliteText}>
                  ELITE adds {PLAN_LIMITS.insightsDays.ELITE} days, week on week, every skill and every count
                </Text>
                <View style={styles.eliteTag}>
                  <Text style={styles.eliteTagText}>ELITE</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
              </View>
            </SectionCard>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, paddingBottom: 40, gap: 14 },
  spinner: { marginTop: 40 },

  factRow:     { flexDirection: "row", gap: 18 },
  fact:        { flex: 1, gap: 4 },
  factDivider: { width: 1, backgroundColor: "rgba(255,255,255,0.1)" },
  factLabel:   { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular },
  factValue:   { color: COLORS.white, fontSize: 22, fontFamily: FONTS.black },

  breakdownList:    { gap: 12 },
  breakdownRow:     { gap: 6 },
  breakdownHeader:  { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  breakdownName:    { color: COLORS.text, fontSize: 13, fontFamily: FONTS.semiBold, flexShrink: 1 },
  breakdownPercent: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.bold },
  breakdownTrack: {
    height:           6,
    borderRadius:     3,
    backgroundColor:  "rgba(255,255,255,0.12)",
    overflow:         "hidden",
  },
  breakdownFill: { height: "100%", borderRadius: 3 },

  pattern:     { gap: 4 },
  divided:     { borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)", paddingTop: 14 },
  patternText: { color: COLORS.white, fontSize: 14, fontFamily: FONTS.semiBold, lineHeight: 20 },
  patternMeta: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, lineHeight: 17 },
  countsRow:   { flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 44, marginBottom: -12 },
  countsText:  { color: COLORS.white, fontSize: 13, fontFamily: FONTS.semiBold },
  tallyList:   { gap: 16, marginTop: 12 },
  tallyGroup:  { gap: 10 },
  tallyTitle:  { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.monoBold, letterSpacing: 1 },
  tallyCount:  { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.monoBold },

  eliteRow:     { flexDirection: "row", alignItems: "center", gap: 12 },
  eliteText:    { flex: 1, color: COLORS.white, fontSize: 13, fontFamily: FONTS.regular, lineHeight: 19 },
  eliteTag:     { borderWidth: 1, borderColor: COLORS.gold, borderRadius: RADIUS.small, paddingHorizontal: 8, paddingVertical: 3 },
  eliteTagText: { color: COLORS.gold, fontSize: 10, fontFamily: FONTS.monoBold, letterSpacing: 1 },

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
