import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, AppState, ActivityIndicator, ScrollView, Animated,
} from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS, SKILL_COLORS, WINDOW_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { useTheme } from "../context/ThemeContext";
import { useTasks } from "../context/TaskContext";
import { useUser } from "../context/UserContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import RewardCard from "../components/RewardCard";
import SkillIcon from "../components/SkillIcon";
import { getNeuralWindowForContract } from "../constants/neural";
import { estimatedXpLabel } from "../utils/estimatedXp";

const TIER_MAX_PAUSE_SECONDS = { 0: 180, 1: 480, 2: 900 };

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

// ── Done state — the shared reward card, centered full-screen ────────────────
// The card plays the whole reveal itself (XP, skill bar, extras, loot drop).
// Continue hands back to TaskContext, which removes the finished contract and
// then plays any level-up / milestone celebrations that were held for after it.
function DoneOverlay({ contract, skillColor, onComplete }) {
  const { finishCompletion } = useTasks();
  const scrollRef = useRef(null);
  const revealed  = useRef(false);

  const scrollToBottom = () => scrollRef.current?.scrollToEnd({ animated: true });

  return (
    // "handled" so the first tap on Continue or a rating isn't spent only on
    // dismissing the keyboard; the inset keeps the reflection note field visible
    // above the keyboard when it opens.
    //
    // A tall reveal (a loot drop especially) makes the card taller than the
    // screen. Once the reveal has played, the view follows the bottom of the card
    // so Continue is already in sight instead of the player having to scroll for
    // it — both when the reveal finishes and when the content grows afterwards
    // (the note field opening).
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={overlay.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      onContentSizeChange={() => { if (revealed.current) scrollToBottom(); }}
    >
      <RewardCard
        contract={contract}
        skillColor={skillColor}
        onComplete={onComplete}
        onFinished={() => finishCompletion(contract.id)}
        onRevealed={() => {
          revealed.current = true;
          // The new height arrives in a later layout pass, so try once more after it.
          scrollToBottom();
          setTimeout(scrollToBottom, 150);
        }}
      />
    </ScrollView>
  );
}

// ── Main session screen ───────────────────────────────────────────────────────
export default function SessionScreen({ contract, onComplete, onAbort, onPause, onResume }) {
  const { accentColor } = useTheme() || {};
  const { user } = useUser() || {};
  const duration     = Number(contract.duration_minutes || 30);
  const totalSeconds = duration * 60;
  const prestige     = Number(contract.prestige_level || 0);
  const skillColor   = SKILL_COLORS[(contract.skill_name || "").toUpperCase()] || COLORS.accent;

  // A brief entrance when the session locks in — this screen only ever mounts
  // once per session (pause/resume update the same instance, not a remount),
  // so this plays exactly once, right when committing to the timer.
  // Spring, not a flat easing curve, and a starting scale actually low enough to
  // read as motion — matches how LevelUpModal/LeaderboardWinCinematic/PrestigeCinematic
  // each play their own arrival (all three: Animated.spring, scale starting 0.7-0.8),
  // just calmer, since starting a session carries less weight than finishing one.
  const reduceMotion = useReducedMotion();
  const enterOpacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const enterScale   = useRef(new Animated.Value(reduceMotion ? 1 : 0.85)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Animated.parallel([
      Animated.timing(enterOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.spring(enterScale,   { toValue: 1, tension: 55, friction: 8, useNativeDriver: true }),
    ]).start();
  }, []);

  const isPaused = !!contract.paused_at;
  const accountTier = user?.account_tier ?? 0;
  const maxPauseSeconds = TIER_MAX_PAUSE_SECONDS[accountTier] ?? 0;
  const pauseSecondsUsed = Number(contract.pause_seconds_used || 0);
  const pauseSecondsRemaining = Math.max(0, maxPauseSeconds - pauseSecondsUsed);

  const getInitial = () => {
    const deadlineMs  = contract.deadline   ? Date.parse(contract.deadline)   : null;
    const serverNowMs = contract.server_now ? Date.parse(contract.server_now) : null;
    if (deadlineMs && serverNowMs && !isNaN(deadlineMs) && !isNaN(serverNowMs)) {
      return Math.max(0, Math.ceil((deadlineMs - serverNowMs) / 1000));
    }
    return totalSeconds;
  };

  const getInitialPauseTimeLeft = () => {
    if (!contract.paused_at) return pauseSecondsRemaining;
    const pausedAtMs = Date.parse(contract.paused_at);
    if (isNaN(pausedAtMs)) return pauseSecondsRemaining;
    const elapsed = Math.floor((Date.now() - pausedAtMs) / 1000);
    return Math.max(0, pauseSecondsRemaining - elapsed);
  };

  const [timeLeft,      setTimeLeft]      = useState(getInitial);
  const [confirmDrop,   setConfirmDrop]   = useState(false);
  const neural = getNeuralWindowForContract(contract);
  const [pauseBusy,     setPauseBusy]     = useState(false);
  const [pauseTimeLeft, setPauseTimeLeft] = useState(getInitialPauseTimeLeft);

  // Tick every second
  useEffect(() => {
    if (isPaused || timeLeft <= 0) return;
    const tick = setTimeout(() => {
      setTimeLeft(prev => {
        const next = Math.max(0, prev - 1);
        if (next === 0) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        return next;
      });
    }, 1000);
    return () => clearTimeout(tick);
  }, [timeLeft, isPaused]);

  // Re-sync to absolute deadline when app returns to foreground
  useEffect(() => {
    if (isPaused) return;
    const deadlineMs = contract.deadline ? Date.parse(contract.deadline) : null;
    if (!deadlineMs) return;
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") {
        setTimeLeft(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
      }
    });
    return () => sub.remove();
  }, [contract.deadline, isPaused]);

  // Resuming a paused session pushes contract.deadline forward without this
  // component remounting (same key), so timeLeft needs its own re-sync here
  // rather than relying on the tick or the AppState effects above.
  useEffect(() => {
    if (isPaused) return;
    const deadlineMs = contract.deadline ? Date.parse(contract.deadline) : null;
    if (!deadlineMs) return;
    setTimeLeft(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
  }, [contract.deadline]);

  const handlePauseToggle = useCallback(async () => {
    if (pauseBusy) return;
    setPauseBusy(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      if (isPaused) {
        await onResume(contract.id);
      } else {
        await onPause(contract.id);
      }
    } finally {
      setPauseBusy(false);
    }
  }, [isPaused, onPause, onResume, contract.id, pauseBusy]);

  // Re-sync the pause countdown whenever a fresh pause begins (paused_at
  // changes from null to a real timestamp), so it starts from the correct
  // remaining allowance rather than the full budget every time.
  useEffect(() => {
    if (!contract.paused_at) return;
    setPauseTimeLeft(getInitialPauseTimeLeft());
  }, [contract.paused_at]);

  // Ticks the pause allowance down while paused. Reaching zero auto-resumes
  // the session rather than waiting on a manual tap — the allowance is a
  // timed break, not an indefinite hold. Resuming early by tapping the
  // button is still possible at any point before this fires.
  useEffect(() => {
    if (!isPaused) return;
    if (pauseTimeLeft <= 0) {
      handlePauseToggle();
      return;
    }
    const tick = setTimeout(() => setPauseTimeLeft(prev => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(tick);
  }, [isPaused, pauseTimeLeft, handlePauseToggle]);

  // Re-sync the pause countdown when the app returns to foreground while paused.
  useEffect(() => {
    if (!isPaused) return;
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") setPauseTimeLeft(getInitialPauseTimeLeft());
    });
    return () => sub.remove();
  }, [isPaused, contract.paused_at]);

  const handleAbort = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    onAbort(contract.id);
    setConfirmDrop(false);
  }, [onAbort, contract.id]);

  const remaining  = Math.min((timeLeft / totalSeconds) * 100, 100);
  const isCritical = timeLeft > 0 && timeLeft < 60;
  const isDone     = timeLeft <= 0;

  if (isDone) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: "rgba(9,12,19,0.86)" }]}>
        <View style={[styles.tint, { backgroundColor: skillColor, opacity: 0.06 }]} />
        <DoneOverlay contract={contract} skillColor={skillColor} onComplete={onComplete} />
      </SafeAreaView>
    );
  }

  const timerColor   = isCritical ? WINDOW_COLORS.redZone : "#ffffff";
  const progressColor = isCritical ? WINDOW_COLORS.redZone : skillColor;

  return (
    <SafeAreaView style={styles.root}>
      {/* Skill colour ambient tint */}
      <View style={[styles.tint, { backgroundColor: skillColor, opacity: neural.isRedzone ? 0 : 0.05 }]} />
      {neural.isRedzone && <View style={styles.rezoneTint} />}

      {/* The padding lives on this inner view. iOS's built-in SafeAreaView replaces its
          own padding with the safe-area insets, so padding set on it never applied and the
          cards ran edge to edge. */}
      <Animated.View style={[styles.content, { opacity: enterOpacity, transform: [{ scale: enterScale }] }]}>
        {/* ── Header ── */}
        <View style={styles.header}>
          {/* Skill + prestige row — centred */}
          <View style={styles.skillRow}>
            <SkillIcon skill={contract.skill_name} size={18} color={skillColor} />
            <Text style={[styles.skillName, { color: skillColor }]}>
              {(contract.skill_name || "GENERAL").toUpperCase()}
            </Text>
            {prestige > 0 && (
              <>
                <Text style={styles.skillDot}>·</Text>
                <View style={styles.prestigeBadge} accessible accessibilityLabel={`Prestige ${prestige}`}>
                  <Text style={styles.prestigeText} numberOfLines={1}>
                    ✦ {prestige}
                  </Text>
                </View>
              </>
            )}
          </View>

          {/* Mission title — centred, dominant */}
          <Text style={styles.missionTitle} numberOfLines={3}>
            {(contract.title || "").toUpperCase()}
          </Text>
        </View>

        {/* ── Timer ── */}
        <View style={styles.timerBlock}>
          <Text style={[styles.timer, { color: isPaused ? "rgba(255,255,255,0.35)" : timerColor }]}>
            {formatTime(timeLeft)}
          </Text>
          {/* Quieter than the timer above it, so the countdown stays the one bright thing.
              It used to take a color from the time of day, which made it a third accent
              next to the skill's own color. */}
          <Text style={[styles.timerLabel, { color: isPaused ? "rgba(255,255,255,0.35)" : COLORS.textMuted }]}>
            {isPaused ? "PAUSED" : "REMAINING"}
          </Text>

          {!confirmDrop && (
            <TouchableOpacity
              style={[
                styles.pauseToggle,
                { borderColor: isPaused ? accentColor : "rgba(255,255,255,0.18)" },
                !isPaused && pauseSecondsRemaining <= 0 && styles.pauseToggleDisabled,
              ]}
              onPress={handlePauseToggle}
              disabled={(!isPaused && pauseSecondsRemaining <= 0) || pauseBusy}
              accessibilityRole="button"
              accessibilityLabel={isPaused ? "Resume session" : "Pause session"}
            >
              {pauseBusy ? (
                <ActivityIndicator color={isPaused ? accentColor : "rgba(255,255,255,0.6)"} size="small" />
              ) : (
                <Text
                  style={[
                    styles.pauseToggleText,
                    isPaused ? { color: accentColor } : pauseSecondsRemaining <= 0 && styles.pauseToggleTextDisabled,
                  ]}
                >
                  {isPaused ? `PAUSED · ${formatTime(pauseTimeLeft)}` : `PAUSE · ${formatTime(pauseSecondsRemaining)} LEFT`}
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* ── Progress bar ── */}
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, {
            width:           `${remaining}%`,
            backgroundColor: progressColor,
            shadowColor:     progressColor,
          }]} />
        </View>

        {/* ── Data row ── */}
        <View style={styles.dataRow}>
          <View style={styles.dataNode}>
            <Text style={styles.dataLabel}>REWARD</Text>
            <Text style={[styles.dataValue, { color: skillColor }]}>{estimatedXpLabel(contract)}</Text>
          </View>
          <View style={styles.dataDivider} />
          <View style={styles.dataNode}>
            <Text style={styles.dataLabel}>NEURAL</Text>
            <Text style={[styles.dataValue, { color: neural.label === "Peak" ? (accentColor || neural.color) : neural.color }]}>
              ×{neural.mult} {neural.label}
            </Text>
          </View>
          <View style={styles.dataDivider} />
          <View style={styles.dataNode}>
            <Text style={styles.dataLabel}>DURATION</Text>
            <Text style={styles.dataValue}>{duration}M</Text>
          </View>
        </View>

        {/* ── Red Zone warning ── */}
        {neural.isRedzone && (
          <View style={styles.redzoneBar}>
            <Text style={styles.redzoneText}>⚠ Red Zone Active — Rewards Halved</Text>
          </View>
        )}

        {/* ── Drop / confirm ── */}
        <View style={styles.dropArea}>
          {confirmDrop ? (
            <View style={styles.confirmRow}>
              <TouchableOpacity
                style={styles.dropConfirmBtn}
                onPress={handleAbort}
                accessibilityRole="button"
                accessibilityLabel="Confirm drop session"
                accessibilityHint="Ends this session early and forfeits its XP and credits"
              >
                <Text style={styles.dropConfirmText}>DROP SESSION</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.keepBtn}
                onPress={() => setConfirmDrop(false)}
                accessibilityRole="button"
                accessibilityLabel="Keep session running"
              >
                <Text style={styles.keepText}>KEEP GOING</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.dropBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setConfirmDrop(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Drop session"
            >
              <Text style={styles.dropText}>DROP</Text>
            </TouchableOpacity>
          )}
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: {
    flex:            1,
    backgroundColor: "transparent",
  },
  content: {
    flex:              1,
    paddingHorizontal: 24,
    gap:               24,
  },
  tint: {
    ...StyleSheet.absoluteFill,
  },
  rezoneTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(255,59,59,0.07)",
  },

  // ── Header ──
  header: {
    gap:        10,
    marginTop:  48,
    alignItems: "center",
  },
  skillRow: {
    flexDirection:  "row",
    alignItems:     "center",
    justifyContent: "center",
    gap:            8,
  },
  skillName: {
    fontFamily:    FONTS.monoBold,
    fontSize:      16,
    fontWeight:    "900",
    letterSpacing: 3,
  },
  skillDot: {
    color:      "rgba(255,255,255,0.4)",
    fontSize:   12,
  },
  // Matches SkillCard's prestige badge on the Dashboard — same "✦ N" gold pill,
  // instead of a spelled-out "PRESTIGE N" that reads as a different UI system.
  prestigeBadge: {
    backgroundColor:   "rgba(251,191,36,0.12)",
    borderRadius:      5,
    paddingHorizontal: 6,
    paddingVertical:   2,
    flexShrink:        1,
  },
  prestigeText: {
    color:         "#fbbf24",
    fontFamily:    FONTS.bold,
    fontSize:      9,
    fontWeight:    "800",
    letterSpacing: 0.3,
  },
  missionTitle: {
    fontFamily:    FONTS.black,
    fontSize:      28,
    fontWeight:    "900",
    color:         "#ffffff",
    letterSpacing: -0.5,
    lineHeight:    32,
    textAlign:     "center",
    paddingHorizontal: 8,
  },

  // ── Timer ──
  timerBlock: {
    flex:           1,
    alignItems:     "center",
    justifyContent: "center",
    gap:            6,
  },
  timer: {
    fontFamily:    FONTS.monoBold,
    fontSize:      80,
    fontWeight:    "700",
    letterSpacing: -4,
    lineHeight:    86,
  },
  timerLabel: {
    fontFamily:    FONTS.monoBold,
    fontSize:      21,
    fontWeight:    "900",
    letterSpacing: 4,
    opacity:       0.9,
  },

  // ── Progress bar ──
  progressTrack: {
    height:          6,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderRadius:    6,
    overflow:        "hidden",
  },
  progressFill: {
    height:        "100%",
    borderRadius:  6,
    shadowOffset:  { width: 0, height: 0 },
    shadowRadius:  8,
    shadowOpacity: 0.8,
    elevation:     3,
  },

  // ── Data row ──
  dataRow: {
    flexDirection:   "row",
    alignItems:      "center",
    justifyContent:  "space-between",
    backgroundColor: "rgba(0,0,0,0.25)",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.07)",
    borderRadius:    12,
    padding:         16,
  },
  dataNode: { flex: 1, alignItems: "center", gap: 4 },
  dataLabel: {
    fontFamily:    FONTS.monoBold,
    fontSize: 11,
    fontWeight:    "700",
    color:         "rgba(255,255,255,0.55)",
    letterSpacing: 1.5,
  },
  dataValue: {
    fontFamily:    FONTS.monoBold,
    fontSize:      13,
    fontWeight:    "700",
    color:         "#ffffff",
    textAlign:     "center",
  },
  dataDivider: {
    width:           1,
    height:          32,
    backgroundColor: "rgba(255,255,255,0.07)",
  },

  pauseToggle: {
    marginTop:         16,
    borderWidth:       1,
    borderRadius:      10,
    paddingVertical:   10,
    paddingHorizontal: 20,
    minWidth:          180,
    alignItems:        "center",
  },
  pauseToggleDisabled: { opacity: 0.4 },
  pauseToggleText: {
    fontFamily:    FONTS.monoBold,
    fontSize:      13,
    fontWeight:    "800",
    color:         "rgba(255,255,255,0.75)",
    letterSpacing: 1.5,
  },
  pauseToggleTextDisabled: { color: "rgba(255,255,255,0.4)" },

  // ── Red Zone bar ──
  redzoneBar: {
    backgroundColor: "rgba(255,59,59,0.1)",
    borderWidth:     1,
    borderColor:     "rgba(255,59,59,0.3)",
    borderRadius:    8,
    paddingVertical: 10,
    alignItems:      "center",
  },
  redzoneText: {
    fontFamily:    FONTS.monoBold,
    fontSize:      11,
    fontWeight:    "900",
    letterSpacing: 2,
    color:         WINDOW_COLORS.redZone,
  },

  // ── Drop ──
  dropArea:   { paddingBottom: 8 },
  confirmRow: { gap: 10 },
  dropConfirmBtn: {
    backgroundColor: "rgba(239,68,68,0.12)",
    borderWidth:     1,
    borderColor:     "rgba(239,68,68,0.5)",
    borderRadius:    12,
    paddingVertical: 16,
    alignItems:      "center",
  },
  dropConfirmText: {
    fontFamily:    FONTS.monoBold,
    fontSize:      13,
    fontWeight:    "900",
    color:         "#fb7185",
    letterSpacing: 2,
  },
  keepBtn: {
    paddingVertical: 12,
    alignItems:      "center",
  },
  keepText: {
    fontFamily:    FONTS.monoBold,
    fontSize:      12,
    fontWeight:    "700",
    color:         "rgba(255,255,255,0.55)",
    letterSpacing: 1.5,
  },
  dropBtn: {
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.1)",
    borderRadius:    12,
    paddingVertical: 14,
    alignItems:      "center",
  },
  dropText: {
    fontFamily:    FONTS.monoBold,
    fontSize:      12,
    fontWeight:    "700",
    color:         "rgba(255,255,255,0.55)",
    letterSpacing: 2,
  },
});

// ── Done overlay styles ───────────────────────────────────────────────────────
const overlay = StyleSheet.create({
  // flexGrow + centering keeps a short card in the middle of the screen, while
  // a tall one (skill bar, achievements, and a loot drop) can still scroll.
  content: {
    flexGrow:       1,
    alignItems:     "center",
    justifyContent: "center",
    padding:        24,
  },
});
