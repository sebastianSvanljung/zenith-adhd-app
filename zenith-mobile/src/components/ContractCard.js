import React, { useState, useEffect, useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet, AppState } from "react-native";
import * as Haptics from "expo-haptics";
import { useTheme } from "../context/ThemeContext";
import { useTasks } from "../context/TaskContext";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { estimatedXpLabel } from "../utils/estimatedXp";
import RewardCard from "./RewardCard";
import SkillIcon from "./SkillIcon";

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

// ── Done state — the shared reward card, inline in the list ──────────────────
// Same card and same reveal as the full-screen SessionScreen. Continue hands
// back to TaskContext, which removes the finished contract and then plays any
// level-up / milestone celebrations that were held for after it.
function DoneCard({ contract, onComplete, skillColor }) {
  const { finishCompletion } = useTasks();

  return (
    <RewardCard
      contract={contract}
      skillColor={skillColor}
      onComplete={onComplete}
      onFinished={() => finishCompletion(contract.id)}
    />
  );
}

// ── Running state ───────────────────────────────────────────────────────────
export default function ContractCard({ contract, onComplete, onAbort }) {
  const { accentColor } = useTheme() || {};
  const duration     = Number(contract.duration_minutes || 30);
  const totalSeconds = duration * 60;

  const getInitial = () => {
    const deadlineMs  = contract.deadline  ? Date.parse(contract.deadline)   : null;
    const serverNowMs = contract.server_now ? Date.parse(contract.server_now) : null;
    // Use server time for the initial calculation so device clock manipulation
    // has no effect. Falls back to duration if server_now is absent.
    if (deadlineMs && serverNowMs && !isNaN(deadlineMs) && !isNaN(serverNowMs)) {
      return Math.max(0, Math.ceil((deadlineMs - serverNowMs) / 1000));
    }
    return totalSeconds;
  };

  const [timeLeft,    setTimeLeft]    = useState(getInitial);
  const [confirmDrop, setConfirmDrop] = useState(false);

  useEffect(() => {
    if (timeLeft <= 0) return;
    const tick = setTimeout(() => {
      setTimeLeft(prev => {
        const next = Math.max(0, prev - 1);
        if (next === 0) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        return next;
      });
    }, 1000);
    return () => clearTimeout(tick);
  }, [timeLeft]);

  // When the app returns to foreground, snap the timer to the real remaining
  // time based on the absolute server deadline — fixes the frozen timer bug
  // when users leave the app to do their actual task.
  useEffect(() => {
    const deadlineMs = contract.deadline ? Date.parse(contract.deadline) : null;
    if (!deadlineMs) return;
    const sub = AppState.addEventListener("change", nextState => {
      if (nextState === "active") {
        setTimeLeft(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
      }
    });
    return () => sub.remove();
  }, [contract.deadline]);

  const skillColor = SKILL_COLORS[(contract.skill_name || "").toUpperCase()] || accentColor || COLORS.accent;
  const remaining  = Math.max(0, Math.min(100, (timeLeft / totalSeconds) * 100));
  const isCritical = timeLeft > 0 && timeLeft < 60;
  const isDone     = timeLeft <= 0;

  const handleAbort = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    onAbort(contract.id);
    setConfirmDrop(false);
  }, [onAbort, contract.id]);

  if (isDone) {
    return <DoneCard contract={contract} onComplete={onComplete} skillColor={skillColor} />;
  }

  return (
    <View style={[styles.card, { borderColor: isCritical ? "rgba(255,68,68,0.4)" : "rgba(255,255,255,0.08)" }]}>
      <View style={[styles.strip, { backgroundColor: skillColor, shadowColor: skillColor }]} />

      <View style={styles.main}>
        <View style={styles.missionHeader}>
          <Text style={styles.missionId}>[{contract.id}]</Text>
          <View style={styles.skillTag}>
            <SkillIcon skill={contract.skill_name} size={11} color={skillColor} />
            <Text style={[styles.skillTagText, { color: skillColor }]}>
              {(contract.skill_name || "GENERAL").toUpperCase()}
            </Text>
          </View>
        </View>

        <Text style={styles.missionTitle}>{(contract.title || "").toUpperCase()}</Text>

        <View style={styles.dataGrid}>
          <View style={styles.dataNode}>
            <Text style={styles.dataLabel}>TIME LEFT</Text>
            <Text style={[styles.dataValue, isCritical && { color: "#ff4444" }]}>
              {formatTime(timeLeft)}
            </Text>
          </View>
          <View style={styles.dataNode}>
            <Text style={styles.dataLabel}>DURATION</Text>
            <Text style={styles.dataValue}>{duration}m</Text>
          </View>
          <View style={styles.dataNode}>
            <Text style={styles.dataLabel}>REWARD</Text>
            <Text style={[styles.dataValue, styles.rewardValue]}>{estimatedXpLabel(contract)}</Text>
          </View>
        </View>

        <View style={styles.progressBar}>
          <View style={[
            styles.progressFill,
            {
              width:           `${remaining}%`,
              backgroundColor: isCritical ? "#ff4444" : skillColor,
              shadowColor:     isCritical ? "#ff4444" : skillColor,
            },
          ]} />
        </View>
      </View>

      {/* Action column */}
      <View style={styles.actions}>
        <View style={styles.lockIndicator}>
          <Text style={styles.lockIcon}>⏸</Text>
        </View>

        {confirmDrop ? (
          <View style={styles.confirmGroup}>
            <TouchableOpacity
              style={styles.abortConfirm}
              onPress={handleAbort}
              accessibilityRole="button"
              accessibilityLabel="Confirm drop mission"
              accessibilityHint="Ends this session early and forfeits its XP and credits"
            >
              <Text style={styles.abortConfirmText}>DROP</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setConfirmDrop(false)}
              accessibilityRole="button"
              accessibilityLabel="Keep mission running"
            >
              <Text style={styles.cancelText}>KEEP</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.abortBtn}
            onPress={() => setConfirmDrop(true)}
            accessibilityRole="button"
            accessibilityLabel="Drop mission"
          >
            <Text style={styles.abortText}>DROP</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ── Running card styles ─────────────────────────────────────────────────────
const styles = StyleSheet.create({
  card: {
    position:        "relative",
    flexDirection:   "row",
    backgroundColor: "rgba(0,0,0,0.30)",
    borderWidth:     1,
    borderRadius:    12,
    marginBottom:    12,
    overflow:        "hidden",
  },
  strip: {
    width:        3,
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 8,
    shadowOpacity: 1,
    elevation:    4,
  },

  main: {
    flex:    1,
    padding: 14,
    gap:     8,
  },

  missionHeader: {
    flexDirection: "row",
    alignItems:    "center",
    gap:           8,
  },
  missionId: {
    fontFamily:    FONTS.monoBold,
    fontSize: 11,
    fontWeight:    "700",
    letterSpacing: 1,
    color:         "rgba(255,255,255,0.55)",
    flexShrink:    0,
  },
  skillTag: {
    flex:              1,
    flexDirection:     "row",
    justifyContent:    "center",
    gap:               6,
    alignItems:        "center",
    backgroundColor:   "rgba(255,255,255,0.04)",
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.07)",
    borderRadius:      4,
    paddingHorizontal: 7,
    paddingVertical:   2,
  },
  skillTagText: {
    fontFamily:    FONTS.black,
    fontSize:      10,
    fontWeight:    "800",
    letterSpacing: 2.5,
  },

  missionTitle: {
    fontFamily:    FONTS.black,
    fontSize:      15,
    fontWeight:    "800",
    color:         "#fff",
    letterSpacing: 0.5,
    lineHeight:    20,
  },

  dataGrid: {
    flexDirection:  "row",
    gap:            16,
    alignItems:     "flex-start",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.04)",
    paddingTop:     8,
    flexWrap:       "wrap",
  },
  dataNode: { gap: 3 },
  dataLabel: {
    fontFamily:    FONTS.monoBold,
    fontSize: 11,
    fontWeight:    "700",
    color:         "rgba(255,255,255,0.55)",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  dataValue: {
    fontFamily:    FONTS.monoBold,
    fontSize:      14,
    fontWeight:    "700",
    color:         "#fff",
  },
  rewardValue: { color: "#00ffa3" },

  progressBar: {
    height:          4,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius:    4,
    overflow:        "hidden",
    marginTop:       4,
  },
  progressFill: {
    height:        "100%",
    borderRadius:  4,
    shadowOffset:  { width: 0, height: 0 },
    shadowRadius:  6,
    shadowOpacity: 0.8,
    elevation:     2,
  },

  actions: {
    width:          72,
    flexShrink:     0,
    backgroundColor: "rgba(255,255,255,0.02)",
    borderLeftWidth: 1,
    borderLeftColor: "rgba(255,255,255,0.05)",
    flexDirection:  "column",
  },
  lockIndicator: {
    flex:           1,
    alignItems:     "center",
    justifyContent: "center",
    opacity:        0.22,
  },
  lockIcon: { fontSize: 18, color: "#fff" },

  abortBtn: {
    flex:           1,
    alignItems:     "center",
    justifyContent: "center",
  },
  abortText: {
    fontFamily:    FONTS.monoBold,
    fontSize: 11,
    fontWeight:    "900",
    color:         "rgba(251,113,133,0.7)",
    letterSpacing: 1,
    textTransform: "uppercase",
  },

  confirmGroup: {
    flex:           1,
    alignItems:     "center",
    justifyContent: "center",
    gap:            8,
  },
  abortConfirm: {
    backgroundColor:   "rgba(251,113,133,0.12)",
    borderWidth:       1,
    borderColor:       "rgba(251,113,133,0.6)",
    borderRadius:      4,
    paddingHorizontal: 8,
    paddingVertical:   4,
  },
  abortConfirmText: {
    fontFamily:    FONTS.monoBold,
    fontSize: 11,
    fontWeight:    "900",
    color:         "#fb7185",
    letterSpacing: 1,
  },
  cancelText: {
    fontFamily:    FONTS.monoBold,
    fontSize: 11,
    fontWeight:    "700",
    color:         "rgba(255,255,255,0.55)",
    letterSpacing: 1,
  },
});

