import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { useScheduledSessions } from "../context/ScheduledSessionContext";
import SkillIcon from "./SkillIcon";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS } from "../constants/layout";
import { formatClockTime } from "../utils/formatSchedule";
import { startTimeMs, isStartOpen, canReroll, formatCountdown } from "../utils/scheduledSession";

// Shown on the Dashboard only when a scheduled Focus Together session is almost due
// (see pickDashboardSession): what the two of you are doing, a countdown, and then the
// Begin button. If the app is open at 0:00 the session starts on its own and this
// card just disappears behind the session screen.
export default function ScheduledSessionCard() {
  const {
    dashboardSession: session, nowMs, autoStartEnabled, hasActiveTask, skippedIds,
    startingId, rerollingId, startSession, rerollSession, skipAutoStart,
  } = useScheduledSessions();
  const { accentColor } = useTheme() || {};

  if (!session) return null;

  const accent = accentColor || COLORS.accent;
  const skillColor = SKILL_COLORS[(session.skillName ?? "").toUpperCase()] ?? accent;
  const starting = startingId === session.id;
  const rerolling = rerollingId === session.id;
  const isOpen = isStartOpen(session, nowMs);
  const startsOnItsOwn = autoStartEnabled && !skippedIds.includes(session.id);

  return (
    <View style={[styles.card, { borderColor: accent + "55" }]}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>FOCUS TOGETHER</Text>
        <Text style={styles.time}>{formatClockTime(startTimeMs(session))}</Text>
      </View>

      <Text style={styles.with}>with {session.partnerUsername} · {session.durationMinutes} min</Text>

      {session.skillName && (
        <View style={styles.assignment}>
          <SkillIcon skill={session.skillName} size={20} color={skillColor} />
          <View style={styles.assignmentText}>
            <Text style={[styles.skillName, { color: skillColor }]}>{session.skillName.toUpperCase()}</Text>
            <Text style={styles.taskTitle}>{session.taskTitle}</Text>
          </View>
        </View>
      )}

      {hasActiveTask && (
        <Text style={styles.note}>You're in a session. Finish it to join {session.partnerUsername}</Text>
      )}

      {!hasActiveTask && !isOpen && (
        <>
          <Text style={styles.countdown}>Starts in {formatCountdown(startTimeMs(session) - nowMs)}</Text>
          <Text style={styles.note}>
            {startsOnItsOwn ? "Begins on its own if the app is open" : "Tap Begin when the time comes"}
          </Text>
          <View style={styles.actions}>
            {canReroll(session, nowMs) && (
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => rerollSession(session)}
                disabled={rerolling}
                accessibilityRole="button"
                accessibilityLabel={`Re-roll the focus, ${session.rerollsLeft} left`}
              >
                {rerolling
                  ? <ActivityIndicator size="small" color={COLORS.textMuted} />
                  : <Text style={styles.secondaryBtnText}>Re-roll · {session.rerollsLeft} left</Text>}
              </TouchableOpacity>
            )}
            {startsOnItsOwn && (
              <TouchableOpacity
                onPress={() => skipAutoStart(session.id)}
                accessibilityRole="button"
                accessibilityLabel="Don't start automatically"
              >
                <Text style={styles.notNowText}>Not now</Text>
              </TouchableOpacity>
            )}
          </View>
        </>
      )}

      {!hasActiveTask && isOpen && (
        <>
          {session.partnerTaskId && (
            <Text style={[styles.note, { color: COLORS.green }]}>{session.partnerUsername} is already in</Text>
          )}
          <TouchableOpacity
            style={[styles.beginBtn, { backgroundColor: accent }]}
            onPress={() => startSession(session)}
            disabled={starting}
            accessibilityRole="button"
            accessibilityLabel={`Begin session with ${session.partnerUsername}`}
          >
            {starting
              ? <ActivityIndicator size="small" color="#030712" />
              : <Text style={styles.beginBtnText}>Begin with {session.partnerUsername}</Text>}
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "rgba(0,0,0,0.25)",
    borderWidth:     1,
    borderRadius:    RADIUS.medium,
    padding:         14,
    gap:             10,
    marginBottom:    16,
  },

  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eyebrow: {
    color:         "rgba(255,255,255,0.3)",
    fontSize:      9,
    fontFamily:    FONTS.bold,
    letterSpacing: 2.5,
  },
  time: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.monoBold },

  with: { color: COLORS.text, fontSize: 14, fontFamily: FONTS.semiBold },

  assignment:     { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 2 },
  assignmentText: { flex: 1, gap: 2 },
  skillName:      { fontSize: 11, fontFamily: FONTS.monoBold, letterSpacing: 1.5 },
  taskTitle:      { color: COLORS.text, fontSize: 16, fontFamily: FONTS.semiBold, lineHeight: 22 },

  // Monospaced so the digits don't shift the line's width every second.
  countdown: { color: COLORS.text, fontSize: 22, fontFamily: FONTS.monoBold },
  note:      { color: "rgba(255,255,255,0.65)", fontSize: 12, fontFamily: FONTS.regular },

  actions: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 2 },
  secondaryBtn: {
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.12)",
    borderRadius:      RADIUS.small,
    paddingHorizontal: 14,
    paddingVertical:   8,
    minWidth:          104,
    alignItems:        "center",
  },
  secondaryBtnText: { color: COLORS.text, fontSize: 12, fontFamily: FONTS.semiBold },
  notNowText:       { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.semiBold },

  beginBtn: {
    borderRadius:    RADIUS.small,
    paddingVertical: 12,
    alignItems:      "center",
  },
  beginBtnText: { color: "#030712", fontSize: 14, fontFamily: FONTS.bold },
});
