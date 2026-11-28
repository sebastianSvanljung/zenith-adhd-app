import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useScheduledSessions } from "../context/ScheduledSessionContext";
import SkillIcon from "./SkillIcon";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { HOME_SURFACE, RADIUS, SURFACE } from "../constants/layout";
import { useHomeCardStyle } from "../hooks/useHomeCardStyle";
import { startTimeMs, isStartOpen, canReroll, formatCountdown } from "../utils/scheduledSession";

// Shown on the Dashboard only when a scheduled Focus Together session is almost due
// (see pickDashboardSession). One thing to look at: the countdown, which turns into
// the Begin button at the start. Under it, what you two are doing, and two small
// actions. If the app is open at 0:00 the session starts on its own and this card just
// disappears behind the session screen.
export default function ScheduledSessionCard() {
  const {
    dashboardSession: session, nowMs, autoStartEnabled, hasActiveTask, skippedIds,
    startingId, rerollingId, startSession, rerollSession, skipAutoStart,
  } = useScheduledSessions();
  const { accentColor } = useTheme() || {};
  const cardStyle = useHomeCardStyle();

  if (!session) return null;

  const accent = accentColor || COLORS.accent;
  const skillColor = SKILL_COLORS[(session.skillName ?? "").toUpperCase()] ?? accent;
  const starting = startingId === session.id;
  const rerolling = rerollingId === session.id;
  const isOpen = isStartOpen(session, nowMs);
  const startsOnItsOwn = autoStartEnabled && !skippedIds.includes(session.id);
  const showReroll = !isOpen && canReroll(session, nowMs);
  const showNotNow = !isOpen && startsOnItsOwn;

  return (
    <View style={[styles.card, cardStyle, { borderColor: accent + "55" }]}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>FOCUS TOGETHER</Text>
        <Text style={styles.partner}>with {session.partnerUsername}</Text>
      </View>

      {hasActiveTask ? (
        <Text style={styles.busy}>You're in a session. Finish it to join {session.partnerUsername}</Text>
      ) : (
        <View style={styles.hero}>
          {isOpen ? (
            <Text style={styles.heroText}>It's time</Text>
          ) : (
            <>
              <Text style={styles.countdown}>{formatCountdown(startTimeMs(session) - nowMs)}</Text>
              <View style={styles.autoRow}>
                <Ionicons name={startsOnItsOwn ? "flash-outline" : "flash-off-outline"} size={12} color={COLORS.textSoft} />
                <Text style={styles.autoText}>{startsOnItsOwn ? "Starts automatically" : "Auto-start off"}</Text>
              </View>
            </>
          )}
        </View>
      )}

      {session.skillName && (
        <View style={styles.assignment}>
          <View style={styles.assignmentIcon}>
            <SkillIcon skill={session.skillName} size={18} color={skillColor} />
          </View>
          <View style={styles.assignmentText}>
            <Text style={styles.skillName}>{session.skillName.toUpperCase()}</Text>
            <Text style={styles.taskTitle} numberOfLines={2}>{session.taskTitle}</Text>
          </View>
          <Text style={styles.duration}>{session.durationMinutes} min</Text>
        </View>
      )}

      {!hasActiveTask && isOpen && (
        <>
          {session.partnerTaskId && (
            <View style={styles.partnerIn}>
              <View style={styles.partnerDot} />
              <Text style={styles.partnerInText}>{session.partnerUsername} is already in</Text>
            </View>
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
              : <Text style={styles.beginBtnText}>Begin</Text>}
          </TouchableOpacity>
        </>
      )}

      {!hasActiveTask && (showReroll || showNotNow) && (
        <View style={styles.actions}>
          {showReroll && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => rerollSession(session)}
              disabled={rerolling}
              accessibilityRole="button"
              accessibilityLabel={`Re-roll the focus, ${session.rerollsLeft} left`}
            >
              {rerolling ? <ActivityIndicator size="small" color={COLORS.textSoft} /> : (
                <>
                  <Ionicons name="refresh-outline" size={15} color={COLORS.text} />
                  <Text style={styles.actionText}>Re-roll</Text>
                  <Text style={styles.actionCount}>{session.rerollsLeft}</Text>
                </>
              )}
            </TouchableOpacity>
          )}
          {showNotNow && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => skipAutoStart(session.id)}
              accessibilityRole="button"
              accessibilityLabel="Don't start automatically"
            >
              <Text style={[styles.actionText, styles.actionTextMuted]}>Not now</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth:     1,
    padding:         16,
    gap:             14,
    marginBottom:    16,
  },

  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eyebrow: {
    color:         COLORS.textSoft,
    fontSize: 11,
    fontFamily:    FONTS.bold,
    letterSpacing: 2.5,
  },
  partner: { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.semiBold },

  // The one thing to look at. Monospaced so the digits don't shift the width each second.
  hero:      { alignItems: "center", gap: 4, paddingVertical: 4 },
  countdown: { color: COLORS.white, fontSize: 44, fontFamily: FONTS.monoBold, letterSpacing: 1 },
  heroText:  { color: COLORS.text, fontSize: 30, fontFamily: FONTS.bold },
  autoRow:   { flexDirection: "row", alignItems: "center", gap: 5 },
  autoText:  { color: COLORS.textSoft, fontSize: 11, fontFamily: FONTS.regular },
  busy:      { color: COLORS.textSoft, fontSize: 13, fontFamily: FONTS.regular, textAlign: "center" },

  assignment: {
    flexDirection:   "row",
    alignItems:      "center",
    gap:             12,
    backgroundColor: SURFACE.inset,
    borderRadius:    RADIUS.small,
    padding:         12,
  },
  assignmentIcon: {
    width:          38,
    height:         38,
    borderRadius:   19,
    alignItems:     "center",
    justifyContent: "center",
    backgroundColor: HOME_SURFACE.seat,
  },
  assignmentText: { flex: 1, gap: 2 },
  skillName:      { color: COLORS.white, fontSize: 11, fontFamily: FONTS.monoBold, letterSpacing: 1.5 },
  taskTitle:      { color: COLORS.text, fontSize: 15, fontFamily: FONTS.semiBold, lineHeight: 20 },
  duration:       { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.monoBold },

  partnerIn:     { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  partnerDot:    { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.green },
  partnerInText: { color: COLORS.white, fontSize: 12, fontFamily: FONTS.semiBold },

  beginBtn: {
    borderWidth:     2,
    borderColor:     COLORS.onAccent,
    borderRadius:    RADIUS.small,
    paddingVertical: 14,
    alignItems:      "center",
  },
  beginBtnText: { color: "#030712", fontSize: 15, fontFamily: FONTS.bold },

  // Two equal buttons side by side, or one full-width if only one applies.
  actions: { flexDirection: "row", gap: 10 },
  actionBtn: {
    flex:              1,
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "center",
    gap:               6,
    height:            40,
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.12)",
    borderRadius:      RADIUS.small,
  },
  actionText:      { color: COLORS.text, fontSize: 13, fontFamily: FONTS.semiBold },
  actionTextMuted: { color: COLORS.textSoft },
  actionCount:     { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.monoBold },
});
