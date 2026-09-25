import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, SafeAreaView, RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import IconLabel from "../components/IconLabel";
import { useFocusEffect } from "@react-navigation/native";
import ScreenHeader from "../components/ScreenHeader";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import { useScheduledSessions } from "../context/ScheduledSessionContext";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import SkillIcon from "../components/SkillIcon";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import {
  fetchFriendsPresence, acceptFocusSession, declineFocusSession, cancelFocusSession,
} from "../services/api";
import { formatClockTime, formatScheduledTime } from "../utils/formatSchedule";
import {
  DASHBOARD_LEAD_MINUTES, startTimeMs, hasPassed, formatCountdown,
} from "../utils/scheduledSession";

const POLL_INTERVAL_MS = 10000;
const MINUTE_MS = 60 * 1000;

function formatElapsed(startedAt) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 60000));
  if (minutes < 1) return "just started";
  return `${minutes}m in`;
}

// Whether to show a countdown, a neutral no-show message, or nothing, based purely on
// the scheduled time and grace period already in the session object. `nowMs` is the
// server's clock, kept ticking by ScheduledSessionContext while a start is close.
function StatusLine({ session, nowMs }) {
  if (session.selfTaskId && !session.partnerTaskId) {
    return <Text style={styles.statusLine}>You've started, waiting for {session.partnerUsername}</Text>;
  }
  if (!session.selfTaskId && session.partnerTaskId) {
    return <Text style={[styles.statusLine, styles.statusLinePositive]}>{session.partnerUsername} has started</Text>;
  }
  if (session.selfTaskId || session.partnerTaskId) return null;

  const scheduledAtMs = startTimeMs(session);
  const graceDeadlineMs = scheduledAtMs + session.graceMinutes * MINUTE_MS;

  if (nowMs < scheduledAtMs) return null;
  if (nowMs < graceDeadlineMs) {
    return (
      <Text style={styles.statusLine}>
        Waiting on {session.partnerUsername}, <Text style={styles.countdown}>{formatCountdown(graceDeadlineMs - nowMs)}</Text> left
      </Text>
    );
  }
  return <Text style={styles.statusLine}>{session.partnerUsername} hasn't joined yet</Text>;
}

// Starting happens from the Dashboard, where the session's card shows up shortly
// before the time. This row is for managing the schedule: who, when, what, cancel.
function UpcomingRow({ session, nowMs, onAccept, onDecline, onCancel }) {
  const startMs = startTimeMs(session);
  const cardAppearsAtMs = startMs - DASHBOARD_LEAD_MINUTES * MINUTE_MS;
  const skillColor = SKILL_COLORS[(session.skillName ?? "").toUpperCase()] ?? COLORS.accent;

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
          {session.skillName && (
            <View style={styles.assignment}>
              <SkillIcon skill={session.skillName} size={14} color={skillColor} />
              <Text style={styles.assignmentText} numberOfLines={1}>
                <Text style={{ color: skillColor }}>{session.skillName}</Text> · {session.taskTitle}
              </Text>
            </View>
          )}
          <StatusLine session={session} nowMs={nowMs} />
          {!session.selfTaskId && (
            <Text style={styles.statusLine}>
              {hasPassed(session, nowMs)
                ? "This one has passed"
                : nowMs < cardAppearsAtMs
                  ? `Shows up on your Dashboard at ${formatClockTime(cardAppearsAtMs)}`
                  : "It's on your Dashboard now"}
            </Text>
          )}
          <View style={styles.actionRow}>
            <TouchableOpacity onPress={() => onCancel(session.id)} accessibilityRole="button" accessibilityLabel="Cancel session">
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

export default function FocusTogetherScreen({ navigation }) {
  const { user, refreshToken } = useUser() || {};
  const { accentColor } = useTheme() || {};
  const activeAccentColor = accentColor || COLORS.accent;
  const isProPlus = (user?.account_tier ?? 0) >= 1;
  const { sessions: upcoming, nowMs, refresh: refreshUpcoming } = useScheduledSessions();

  const [sessions,   setSessions]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadPresence = useCallback(() => {
    return fetchFriendsPresence()
      .then(response => setSessions(response.data?.sessions ?? []))
      .catch(() => setSessions([]));
  }, []);

  useEffect(() => {
    setLoading(true);
    loadPresence().finally(() => setLoading(false));

    const interval = setInterval(loadPresence, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [loadPresence]);

  // Returning from ScheduleFocusSessionScreen (or after accepting/declining)
  // should show the change immediately, not wait for the next check.
  useFocusEffect(useCallback(() => { refreshUpcoming(); loadPresence(); }, [refreshUpcoming, loadPresence]));

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshUpcoming(), loadPresence()]);
    setRefreshing(false);
  };

  const handleAccept = (id) => refreshToken().then(() => acceptFocusSession(id)).then(refreshUpcoming).catch(() => {});
  const handleDecline = (id) => refreshToken().then(() => declineFocusSession(id)).then(refreshUpcoming).catch(() => {});
  const handleCancel = (id) => refreshToken().then(() => cancelFocusSession(id)).then(refreshUpcoming).catch(() => {});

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
              <IconLabel icon="calendar-outline" textStyle={styles.sectionLabel}>Upcoming</IconLabel>
              <View style={styles.section}>
                {upcoming.map((session, index) => (
                  <View key={session.id} style={index > 0 && styles.rowDivided}>
                    <UpcomingRow
                      session={session}
                      nowMs={nowMs}
                      onAccept={handleAccept}
                      onDecline={handleDecline}
                      onCancel={handleCancel}
                    />
                  </View>
                ))}
              </View>
            </>
          )}

          <IconLabel icon="pulse-outline" textStyle={styles.sectionLabel}>Right now</IconLabel>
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
                return (
                  <View key={session.username ?? index} style={[styles.row, index > 0 && styles.rowDivided]}>
                    {isProPlus && <SkillIcon skill={session.skillName} size={16} color={skillColor} style={styles.rowIcon} />}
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
    fontSize: 11,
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
  assignment:     { flexDirection: "row", alignItems: "center", gap: 8 },
  assignmentText: { flex: 1, color: COLORS.text, fontSize: 12, fontFamily: FONTS.semiBold },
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

  upgradeHint: {
    color:      "rgba(255,255,255,0.55)",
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
