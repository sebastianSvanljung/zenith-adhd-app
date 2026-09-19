import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, SafeAreaView, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import ScreenHeader from "../components/ScreenHeader";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SKILL_ICONS } from "../constants/skills";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import {
  fetchFriendsPresence, fetchUpcomingFocusSessions,
  acceptFocusSession, declineFocusSession, cancelFocusSession,
} from "../services/api";
import { formatClockTime, formatScheduledTime } from "../utils/formatSchedule";

const POLL_INTERVAL_MS = 10000;

function formatElapsed(startedAt) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 60000));
  if (minutes < 1) return "just started";
  return `${minutes}m in`;
}

function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// The one piece of client-side-only logic in this feature: whether to show
// a countdown, a neutral no-show message, or nothing, based purely on the
// scheduled time + grace period already present in the session object — no
// new server mechanism needed for this (see focusTogether.js / the plan).
function StatusLine({ session }) {
  const needsTicking = session.status === "ACCEPTED" && !session.selfTaskId && !session.partnerTaskId;
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!needsTicking) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [needsTicking]);

  if (session.selfTaskId && !session.partnerTaskId) {
    return <Text style={styles.statusLine}>You've started — waiting for {session.partnerUsername}</Text>;
  }
  if (!session.selfTaskId && session.partnerTaskId) {
    return <Text style={[styles.statusLine, styles.statusLinePositive]}>{session.partnerUsername} has started — join them!</Text>;
  }
  if (!needsTicking) return null;

  const scheduledAtMs = new Date(session.scheduledAt).getTime();
  const graceDeadlineMs = scheduledAtMs + session.graceMinutes * 60000;

  if (now < scheduledAtMs) return null;
  if (now < graceDeadlineMs) {
    return (
      <Text style={styles.statusLine}>
        Waiting on {session.partnerUsername} — <Text style={styles.countdown}>{formatCountdown(graceDeadlineMs - now)}</Text> left
      </Text>
    );
  }
  return <Text style={styles.statusLine}>{session.partnerUsername} hasn't joined yet — start whenever you're ready</Text>;
}

function UpcomingRow({ session, onAccept, onDecline, onCancel, onStart }) {
  // Starting only counts as "this session" from a little before the scheduled
  // time (the server enforces the same window when linking the task). The
  // 10s poll re-renders this row, so no timer of its own is needed here.
  const startOpensAtMs = new Date(session.scheduledAt).getTime() - session.earlyStartMinutes * 60000;
  const canStart = Date.now() >= startOpensAtMs;

  return (
    <View style={styles.upcomingRow}>
      <View style={styles.upcomingHeader}>
        <Text style={styles.upcomingName} numberOfLines={1}>
          {session.status === "PENDING" && !session.isCreator
            ? `${session.partnerUsername} wants to focus together`
            : session.partnerUsername}
        </Text>
        <Text style={styles.upcomingTime}>{formatScheduledTime(session.scheduledAt)}</Text>
      </View>

      {session.status === "PENDING" && !session.isCreator && (
        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.acceptBtn} onPress={() => onAccept(session.id)} accessibilityRole="button" accessibilityLabel="Accept invite">
            <Text style={styles.acceptBtnText}>Accept</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.declineBtn} onPress={() => onDecline(session.id)} accessibilityRole="button" accessibilityLabel="Decline invite">
            <Text style={styles.declineBtnText}>Decline</Text>
          </TouchableOpacity>
        </View>
      )}

      {session.status === "PENDING" && session.isCreator && (
        <View style={styles.actionRow}>
          <Text style={styles.waitingText}>Waiting on {session.partnerUsername} to respond</Text>
          <TouchableOpacity onPress={() => onCancel(session.id)} accessibilityRole="button" accessibilityLabel="Cancel invite">
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      )}

      {session.status === "ACCEPTED" && (
        <>
          <StatusLine session={session} />
          {!session.selfTaskId && !canStart && (
            <Text style={styles.statusLine}>You can start from {formatClockTime(startOpensAtMs)}</Text>
          )}
          {!session.selfTaskId && (
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.startBtn, !canStart && styles.startBtnDisabled]}
                onPress={() => onStart(session)}
                disabled={!canStart}
                accessibilityRole="button"
                accessibilityLabel="Start session"
                accessibilityState={{ disabled: !canStart }}
              >
                <Text style={[styles.startBtnText, !canStart && styles.startBtnTextDisabled]}>Start Session</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => onCancel(session.id)} accessibilityRole="button" accessibilityLabel="Cancel session">
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </View>
  );
}

export default function FocusTogetherScreen({ navigation }) {
  const { user } = useUser() || {};
  const { accentColor } = useTheme() || {};
  const activeAccentColor = accentColor || COLORS.accent;
  const isProPlus = (user?.account_tier ?? 0) >= 1;

  const [sessions,   setSessions]   = useState([]);
  const [upcoming,   setUpcoming]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    return Promise.all([
      fetchFriendsPresence().then(response => setSessions(response.data?.sessions ?? [])).catch(() => setSessions([])),
      fetchUpcomingFocusSessions().then(response => setUpcoming(response.data?.sessions ?? [])).catch(() => setUpcoming([])),
    ]);
  }, []);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));

    const interval = setInterval(load, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [load]);

  // Returning from ScheduleFocusSessionScreen (or after accepting/declining)
  // should show the change immediately, not wait up to 10s for the next poll.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleAccept = (id) => acceptFocusSession(id).then(load).catch(() => {});
  const handleDecline = (id) => declineFocusSession(id).then(load).catch(() => {});
  const handleCancel = (id) => cancelFocusSession(id).then(load).catch(() => {});
  const handleStart = (session) => {
    navigation.navigate("Tabs", {
      screen: "Home",
      params: { focusSessionId: session.id, suggestedDurationMinutes: session.durationMinutes },
    });
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader
        title="Focus Together"
        subtitle={loading ? "Loading…" : `${sessions.length} of your friends focusing`}
        onBack={() => navigation.goBack()}
      >
        <TouchableOpacity
          style={styles.scheduleBtn}
          onPress={() => navigation.navigate("ScheduleFocusSession")}
          accessibilityRole="button"
          accessibilityLabel="Schedule a session"
        >
          <Ionicons name="add" size={16} color={activeAccentColor} />
          <Text style={[styles.scheduleBtnText, { color: activeAccentColor }]}>Schedule</Text>
        </TouchableOpacity>
      </ScreenHeader>

      {loading ? (
        <ActivityIndicator color={activeAccentColor} style={styles.spinner} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={activeAccentColor} />}
        >
          {upcoming.length > 0 && (
            <>
              <Text style={styles.sectionLabel}>Upcoming</Text>
              <View style={styles.section}>
                {upcoming.map((session, index) => (
                  <View key={session.id} style={index > 0 && styles.rowDivided}>
                    <UpcomingRow
                      session={session}
                      onAccept={handleAccept}
                      onDecline={handleDecline}
                      onCancel={handleCancel}
                      onStart={handleStart}
                    />
                  </View>
                ))}
              </View>
            </>
          )}

          <Text style={styles.sectionLabel}>Right now</Text>
          {sessions.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No friends focusing right now</Text>
              <Text style={styles.emptyDetail}>Check back in a bit, or start a session yourself.</Text>
            </View>
          ) : (
            <View style={styles.section}>
              {sessions.map((session, index) => {
                const displayName = (session.skillName || "").toUpperCase();
                const skillColor  = SKILL_COLORS[displayName] || activeAccentColor;
                const skillIcon   = SKILL_ICONS[displayName] || "ellipse-outline";
                return (
                  <View key={session.username ?? index} style={[styles.row, index > 0 && styles.rowDivided]}>
                    {isProPlus && <Ionicons name={skillIcon} size={16} color={skillColor} style={styles.rowIcon} />}
                    <View style={styles.rowBody}>
                      <Text style={styles.rowName}>
                        {session.username} is focusing{isProPlus ? ` on ${session.skillName}` : ""}
                      </Text>
                      {isProPlus && <Text style={styles.rowElapsed}>{formatElapsed(session.startedAt)}</Text>}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {!isProPlus && sessions.length > 0 && (
            <Text style={styles.upgradeHint}>PRO unlocks seeing what skill and how long.</Text>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, paddingBottom: 40, gap: 4 },
  spinner: { marginTop: 40 },

  scheduleBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  scheduleBtnText: { fontSize: 13, fontFamily: FONTS.semiBold },

  sectionLabel: {
    color:         COLORS.textMuted,
    fontSize:      10,
    letterSpacing: 2,
    textTransform: "uppercase",
    fontFamily:    FONTS.bold,
    marginTop:     14,
    marginBottom:  6,
  },

  section: {
    backgroundColor: SURFACE.card,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.medium,
    overflow:        "hidden",
  },
  row: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               10,
    paddingHorizontal: 14,
    paddingVertical:   13,
  },
  rowDivided: { borderTopWidth: 1, borderTopColor: SURFACE.inset },
  rowIcon:    { width: 18, textAlign: "center" },
  rowBody:    { flex: 1, gap: 2 },
  rowName:    { color: COLORS.text, fontSize: 13, fontFamily: FONTS.semiBold },
  rowElapsed: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.regular },

  upcomingRow:    { paddingHorizontal: 14, paddingVertical: 13, gap: 6 },
  upcomingHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  upcomingName:   { color: COLORS.text, fontSize: 13, fontFamily: FONTS.semiBold, flex: 1 },
  upcomingTime:   { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular },
  statusLine:     { color: "rgba(255,255,255,0.65)", fontSize: 12, fontFamily: FONTS.regular },
  statusLinePositive: { color: COLORS.green },
  // Monospaced so the digits don't shift the line's width every second.
  countdown:      { color: COLORS.text, fontFamily: FONTS.monoBold },

  actionRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  waitingText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, flex: 1 },
  cancelText:  { color: COLORS.red, fontSize: 12, fontFamily: FONTS.semiBold },

  acceptBtn: {
    backgroundColor:   COLORS.accent,
    borderRadius:      RADIUS.small,
    paddingHorizontal: 16,
    paddingVertical:   8,
  },
  acceptBtnText: { color: "#030712", fontSize: 12, fontFamily: FONTS.bold },
  declineBtn: {
    borderWidth:       1,
    borderColor:       SURFACE.cardBorder,
    borderRadius:      RADIUS.small,
    paddingHorizontal: 16,
    paddingVertical:   8,
  },
  declineBtnText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.semiBold },

  startBtn: {
    backgroundColor:   COLORS.accent,
    borderRadius:      RADIUS.small,
    paddingHorizontal: 16,
    paddingVertical:   8,
  },
  startBtnText: { color: "#030712", fontSize: 12, fontFamily: FONTS.bold },
  startBtnDisabled:     { backgroundColor: "rgba(255,255,255,0.08)" },
  startBtnTextDisabled: { color: COLORS.textMuted },

  upgradeHint: {
    color:      "rgba(255,255,255,0.3)",
    fontSize:   11,
    fontFamily: FONTS.regular,
    marginTop:  10,
    textAlign:  "center",
  },

  emptyState:  { alignItems: "center", paddingVertical: 48, gap: 8 },
  emptyTitle:  { color: COLORS.text, fontSize: 14, fontFamily: FONTS.semiBold },
  emptyDetail: {
    color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular,
    textAlign: "center", paddingHorizontal: 24,
  },
});
