import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, ActivityIndicator, Animated, Easing, useWindowDimensions,
} from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS, SKILL_COLORS, WINDOW_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { skillDisplayName } from "../constants/skills";
import { useTheme } from "../context/ThemeContext";
import { useTasks } from "../context/TaskContext";
import { useUser } from "../context/UserContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useCountdown } from "../hooks/useCountdown";
import RewardCeremony from "../components/RewardCeremony";
import RewardWash from "../components/RewardWash";
import SkillIcon from "../components/SkillIcon";
import SessionRing from "../components/SessionRing";
import SessionDeepFocusRow from "../components/SessionDeepFocusRow";
import { getPermissionStatus, getSelectionCounts } from "../services/deepFocus";
import { CEREMONY_TIMING, weightTierFor } from "../constants/rewardCeremony";
import { getNeuralWindowForContract } from "../constants/neural";
import { estimatedXpLabel } from "../utils/estimatedXp";
import { getSessionDeepFocus } from "../utils/sessionDeepFocus";
import { sessionEndWarning } from "../utils/sessionEndWarning";
import { TIER_MAX_PAUSE_SECONDS } from "../constants/pause";
import {
  FINAL_SECONDS, FINAL_SECONDS_RED, PAUSED_TIMER,
  SESSION_DIM, SESSION_PANEL, SESSION_TEXT, SESSION_TEXT_SOFT,
} from "../constants/sessionLook";

const WINDOW_LINES = {
  "Peak":       "Peak hours, 1.25x XP",
  "Hyperfocus": "Hyperfocus hours, 1.5x XP",
  "Red Zone":   "Red Zone, half rewards",
};

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

// ── Done state — the reward ceremony, filling the screen ─────────────────────
// RewardCeremony plays the whole reveal itself (XP, skill ledger, loot drop).
// Continue hands back to TaskContext, which removes the finished contract and
// then plays any level-up / milestone celebrations that were held for after it.
function DoneLayer({ contract, skillColor, onComplete }) {
  const { finishCompletion } = useTasks();

  return (
    <RewardCeremony
      contract={contract}
      skillColor={skillColor}
      onComplete={onComplete}
      onFinished={() => finishCompletion(contract.id)}
    />
  );
}

// One beat for each of the last seconds, started by the countdown changing.
function useSecondBeat(isBeating, secondsLeft, reduceMotion) {
  const beat = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!isBeating || reduceMotion) return;
    const pulse = Animated.sequence([
      Animated.timing(beat, { toValue: 1.12, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(beat, { toValue: 1,    duration: 480, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    pulse.start();
    return () => {
      pulse.stop();
      beat.setValue(1);
    };
  }, [isBeating, secondsLeft, reduceMotion]);
  return beat;
}

// ── Main session screen ───────────────────────────────────────────────────────
export default function SessionScreen({ contract, onComplete, onAbort, onPause, onResume }) {
  const { accentColor } = useTheme() || {};
  const { user } = useUser() || {};
  const { deepFocus } = useTasks();
  const { width, height } = useWindowDimensions();
  const duration     = Number(contract.duration_minutes || 30);
  const totalSeconds = duration * 60;
  const prestige     = Number(contract.prestige_level || 0);
  const skillColor   = SKILL_COLORS[(contract.skill_name || "").toUpperCase()] || COLORS.accent;
  const skillName    = skillDisplayName(contract.skill_name);
  const accent       = accentColor || COLORS.accent;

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

  const timeLeft = useCountdown({
    deadline: contract.deadline,
    pausedAt: contract.paused_at,
    fallbackSeconds: totalSeconds,
    onFinished: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  });

  const pausedAtMs = Date.parse(contract.paused_at);
  const pauseTimeLeft = useCountdown({
    deadline: Number.isNaN(pausedAtMs) ? undefined : new Date(pausedAtMs + pauseSecondsRemaining * 1000).toISOString(),
    fallbackSeconds: pauseSecondsRemaining,
  });

  const [confirmDrop,   setConfirmDrop]   = useState(false);
  const neural = getNeuralWindowForContract(contract);
  const [pauseBusy,     setPauseBusy]     = useState(false);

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

  // The allowance is a timed break: when it runs out the session resumes by itself.
  useEffect(() => {
    if (isPaused && pauseTimeLeft <= 0) handlePauseToggle();
  }, [isPaused, pauseTimeLeft, handlePauseToggle]);

  const handleAbort = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    onAbort(contract.id);
    setConfirmDrop(false);
  }, [onAbort, contract.id]);

  const isDone       = timeLeft <= 0;
  const isLastMinute = !isDone && timeLeft <= 60;
  const isFinal      = !isDone && !isPaused && timeLeft <= FINAL_SECONDS;
  const beat         = useSecondBeat(isFinal, timeLeft, reduceMotion);
  const ringSize     = Math.round(Math.min(264, width * 0.68, height * 0.32));
  const xpLabel      = estimatedXpLabel(contract);
  const windowLine   = WINDOW_LINES[neural.label];
  const timerColor   = isFinal ? FINAL_SECONDS_RED : isPaused ? PAUSED_TIMER : SESSION_TEXT;
  const canPause     = isPaused || pauseSecondsRemaining > 0;

  // Read on each redraw, so a change made in iOS Settings shows as soon as Tamiro is back.
  const deepFocusRow = getSessionDeepFocus({
    record:      deepFocus?.record,
    sessionId:   contract.id,
    isPaused,
    access:      getPermissionStatus(),
    counts:      getSelectionCounts(),
    blockFailed: deepFocus?.blockFailed,
  });

  // At 0:00 the timer screen does not cut away: it stays mounted for a short fade
  // while the reward layer takes over underneath it, so the sky never goes dark
  // in between. A session that is already over when this screen opens (the app
  // was in the background at the deadline) has no timer worth fading, so it
  // starts with the running layer gone.
  const runningFade = useRef(new Animated.Value(1)).current;
  const runningOpacity = useRef(Animated.multiply(enterOpacity, runningFade)).current;
  const [runningGone, setRunningGone] = useState(isDone);
  useEffect(() => {
    if (!isDone || runningGone) return;
    if (reduceMotion) { setRunningGone(true); return; }
    Animated.timing(runningFade, {
      toValue:         0,
      duration:        CEREMONY_TIMING.runningFadeMs,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => { if (finished) setRunningGone(true); });
  }, [isDone, reduceMotion]);

  const washPeak = weightTierFor(duration, { isRedzone: neural.isRedzone }).washPeak;

  return (
    <View style={styles.root}>
      {/* Outside the safe area view, so the dim reaches the screen's edges. */}
      <Animated.View pointerEvents="none" style={[styles.dim, { opacity: enterOpacity }]} />
      {isDone && <RewardWash color={skillColor} peak={washPeak} />}

      <SafeAreaView style={styles.root}>
        {/* Both layers live inside this one view so they respect the safe-area padding
            together: the running layer can then sit on top of the reward layer
            (absolute, inside this view) while it fades out. */}
        <View style={styles.layers}>
          {/* The padding lives on this inner view. iOS's built-in SafeAreaView replaces its
              own padding with the safe-area insets, so padding set on it never applied and the
              cards ran edge to edge. */}
          {!runningGone && (
          <Animated.View
            pointerEvents={isDone ? "none" : "auto"}
            style={[styles.content, isDone && StyleSheet.absoluteFill, { opacity: runningOpacity, transform: [{ scale: enterScale }] }]}
          >
            {/* ── Header ── */}
            <View style={styles.header}>
              <View style={styles.skillRow}>
                <View style={[styles.skillBadge, { backgroundColor: skillColor }]}>
                  <SkillIcon skill={contract.skill_name} size={18} color={COLORS.onAccent} />
                  <Text style={styles.skillName}>{skillName}</Text>
                </View>
                {prestige > 0 && (
                  <View style={styles.prestigeBadge} accessible accessibilityLabel={`Prestige ${prestige}`}>
                    <Text style={styles.prestigeText} numberOfLines={1}>✦ {prestige}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.missionTitle} numberOfLines={3}>{contract.title || ""}</Text>
            </View>

            {/* ── Timer ── */}
            <View style={styles.timerBlock}>
              <SessionRing
                size={ringSize}
                fraction={Math.max(0, Math.min(timeLeft / totalSeconds, 1))}
                color={isFinal ? FINAL_SECONDS_RED : skillColor}
                strokeWidth={isLastMinute ? 12 : 9}
                appsClosed={deepFocusRow?.state === "closed"}
              >
                <Animated.Text
                  style={[styles.timer, { color: timerColor, transform: [{ scale: beat }] }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatTime(timeLeft)}
                </Animated.Text>
                <Text style={styles.timerLabel}>
                  {isPaused ? "paused" : isLastMinute ? "last minute" : `left of ${duration} min`}
                </Text>
              </SessionRing>

              {xpLabel.startsWith("+") && <Text style={styles.reward}>{xpLabel} when you finish</Text>}
              {windowLine && (
                <View style={styles.windowBadge}>
                  {neural.isRedzone && <View style={styles.redzoneDot} />}
                  <Text style={styles.windowText}>{windowLine}</Text>
                </View>
              )}
            </View>

            {/* ── Controls ── */}
            {confirmDrop ? (
              <View style={styles.controls}>
                <View style={styles.warning}>
                  <Text style={styles.warningTitle}>End this session now?</Text>
                  <Text style={styles.warningText}>
                    {sessionEndWarning({
                      createdAt: contract.created_at,
                      streak:    user?.streak ?? 0,
                      hasShield: Boolean(user?.streak_shield),
                      now:       Date.now(),
                    })}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.button, styles.endButton]}
                  onPress={handleAbort}
                  accessibilityRole="button"
                  accessibilityLabel="Confirm end session"
                >
                  <Text style={styles.endButtonText}>End session</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.button, styles.centered, { backgroundColor: accent }]}
                  onPress={() => setConfirmDrop(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Keep session running"
                >
                  <Text style={[styles.buttonText, styles.buttonTextOnAccent]}>Keep going</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.controls}>
                {deepFocusRow && (
                  <SessionDeepFocusRow
                    row={deepFocusRow}
                    onTurnOn={() => deepFocus.turnOn(contract.id)}
                    onTurnOff={() => deepFocus.turnOff(contract.id)}
                  />
                )}

                {canPause ? (
                  <TouchableOpacity
                    style={[styles.button, isPaused && { backgroundColor: accent }]}
                    onPress={handlePauseToggle}
                    disabled={pauseBusy}
                    accessibilityRole="button"
                    accessibilityLabel={isPaused ? "Resume session" : "Pause session"}
                  >
                    {pauseBusy ? (
                      <ActivityIndicator color={isPaused ? COLORS.onAccent : SESSION_TEXT} size="small" />
                    ) : (
                      <>
                        <Text style={[styles.buttonText, isPaused && styles.buttonTextOnAccent]}>
                          {isPaused ? "Resume" : "Pause"}
                        </Text>
                        <Text style={[styles.buttonDetail, isPaused && styles.buttonTextOnAccent]}>
                          {isPaused ? `${formatTime(pauseTimeLeft)} of break left` : `${formatTime(pauseSecondsRemaining)} left`}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.noPause}>No pause time left</Text>
                )}

                <TouchableOpacity
                  style={styles.quietButton}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    setConfirmDrop(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="End session early"
                >
                  <Text style={styles.quietText}>End early</Text>
                </TouchableOpacity>
              </View>
            )}
          </Animated.View>
          )}

          {isDone && <DoneLayer contract={contract} skillColor={skillColor} onComplete={onComplete} />}
        </View>
      </SafeAreaView>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: "transparent" },
  layers: { flex: 1 },
  content: {
    flex:              1,
    paddingHorizontal: 24,
    paddingBottom:     8,
    gap:               16,
  },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: SESSION_DIM },

  // ── Header ──
  header:   { gap: 12, marginTop: 28, alignItems: "center" },
  skillRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  skillBadge: {
    flexDirection:   "row",
    alignItems:      "center",
    gap:             8,
    borderRadius:    999,
    paddingVertical: 9,
    paddingLeft:     14,
    paddingRight:    18,
  },
  skillName: { fontFamily: FONTS.black, fontSize: 18, color: COLORS.onAccent },
  // Matches SkillCard's prestige badge on the Dashboard — same "✦ N" gold pill,
  // instead of a spelled-out "PRESTIGE N" that reads as a different UI system.
  prestigeBadge: {
    backgroundColor:   SESSION_PANEL,
    borderRadius:      8,
    paddingHorizontal: 8,
    paddingVertical:   4,
  },
  prestigeText: { color: COLORS.gold, fontFamily: FONTS.bold, fontSize: 12 },
  missionTitle: {
    fontFamily:        FONTS.black,
    fontSize:          26,
    lineHeight:        31,
    color:             SESSION_TEXT,
    textAlign:         "center",
    paddingHorizontal: 8,
  },

  // ── Timer ──
  timerBlock: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  timer:      { fontFamily: FONTS.monoBold, fontSize: 56, letterSpacing: -2 },
  timerLabel: { fontFamily: FONTS.semiBold, fontSize: 15, color: SESSION_TEXT_SOFT },
  reward:     { fontFamily: FONTS.bold, fontSize: 17, color: SESSION_TEXT },
  windowBadge: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               8,
    borderRadius:      999,
    paddingVertical:   6,
    paddingHorizontal: 12,
    backgroundColor:   SESSION_PANEL,
  },
  redzoneDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: WINDOW_COLORS.redZone },
  windowText: { fontFamily: FONTS.semiBold, fontSize: 13, color: SESSION_TEXT },

  // ── Controls ──
  controls: { gap: 10 },
  button: {
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "space-between",
    minHeight:         52,
    borderRadius:      14,
    paddingHorizontal: 20,
    backgroundColor:   SESSION_PANEL,
  },
  centered:           { justifyContent: "center" },
  buttonText:         { fontFamily: FONTS.bold, fontSize: 16, color: SESSION_TEXT },
  buttonDetail:       { fontFamily: FONTS.semiBold, fontSize: 13, color: SESSION_TEXT_SOFT },
  buttonTextOnAccent: { color: COLORS.onAccent },
  noPause: {
    fontFamily:      FONTS.semiBold,
    fontSize:        14,
    color:           SESSION_TEXT_SOFT,
    textAlign:       "center",
    paddingVertical: 12,
  },
  quietButton: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  quietText:   { fontFamily: FONTS.semiBold, fontSize: 15, color: SESSION_TEXT_SOFT },

  warning:      { gap: 4, alignItems: "center", paddingBottom: 4 },
  warningTitle: { fontFamily: FONTS.bold, fontSize: 17, color: SESSION_TEXT, textAlign: "center" },
  warningText:  { fontFamily: FONTS.semiBold, fontSize: 14, lineHeight: 19, color: SESSION_TEXT_SOFT, textAlign: "center" },
  endButton:     { justifyContent: "center", borderWidth: 1, borderColor: COLORS.dangerText },
  endButtonText: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.dangerText },
});
