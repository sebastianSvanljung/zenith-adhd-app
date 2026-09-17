import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, AppState, ActivityIndicator,
} from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { CREDITS_ICON } from "../constants/currency";
import { useTheme } from "../context/ThemeContext";
import { useTasks } from "../context/TaskContext";
import { useUser } from "../context/UserContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import SparkBurst from "../components/SparkBurst";

// ── Neural Clock window — mirrors server getNeuralMult() ─────────────────────
function getNeuralWindow() {
  const hour = new Date().getHours();
  if (hour >= 0  && hour < 5)  return { mult: 0.5,  label: "REDZONE",    color: "#ff4444", isRedzone: true  };
  if (hour >= 8  && hour < 11) return { mult: 1.25, label: "PEAK",       color: "#22d3ee", isRedzone: false };
  if (hour >= 22)              return { mult: 1.5,  label: "HYPERFOCUS", color: "#a78bfa", isRedzone: false };
  return { mult: 1.0, label: "STANDARD", color: "rgba(255,255,255,0.25)", isRedzone: false };
}

const TIER_MAX_PAUSE_SECONDS = { 0: 180, 1: 480, 2: 900 };

// ── Solar phase accent for the "REMAINING" label ──────────────────────────────
// Colors sampled from the sky palette bottom gradients so the label feels
// part of the backdrop rather than floating over it.
const PHASE_LABEL_COLOR = {
  morning: "#ffb3a0",
  day:     "#60a5fa",
  noon:    "#38bdf8",
  evening: "#fb923c",
  sunset:  "#f97316",
  night:   "#94a3b8",
};

function getSolarLabelColor() {
  const hour = new Date().getHours();
  if (hour >= 6  && hour < 9)  return PHASE_LABEL_COLOR.morning;
  if (hour >= 9  && hour < 12) return PHASE_LABEL_COLOR.day;
  if (hour >= 12 && hour < 17) return PHASE_LABEL_COLOR.noon;
  if (hour >= 17 && hour < 20) return PHASE_LABEL_COLOR.evening;
  if (hour >= 20 && hour < 22) return PHASE_LABEL_COLOR.sunset;
  return PHASE_LABEL_COLOR.night;
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

// Single-tier celebration for a session that earned something extra — a
// level-up, an achievement, a comeback bonus, or an active Neural Clock
// multiplier. Not tiered like loot rarity since there's only one real
// distinction here: routine session, or one that earned something more.
const CELEBRATION = { sparkCount: 10, sparkDistance: 80, glowAlpha: "20", burstDuration: 750 };

// ── Done state — mirrors ContractCard DoneCard but full-screen ────────────────
function DoneOverlay({ contract, skillColor, onComplete }) {
  const { loadContracts, removeContract, setLoot } = useTasks();
  const reduceMotion = useReducedMotion();
  const [phase,        setPhase]        = useState("idle");
  const [displayXP,    setDisplayXP]    = useState(0);
  const [sessionCr,    setSessionCr]    = useState(0);
  const [comebackCr,   setComebackCr]   = useState(0);
  const [isPending,    setIsPending]    = useState(false);
  const [isLeaving,    setIsLeaving]    = useState(false);
  const [neuralWindow, setNeuralWindow] = useState(() => getNeuralWindow());
  const [unlockedAchievements, setUnlockedAchievements] = useState([]);
  const [isBigMoment,  setIsBigMoment]  = useState(false);
  const dropRef = useRef(null);

  const runReveal = (actualReward) => {
    setPhase("revealing");
    const target = actualReward || 0;
    const steps  = 28;
    let step = 0;
    const intervalId = setInterval(() => {
      step++;
      setDisplayXP(Math.round((target / steps) * step));
      if (step >= steps) {
        setDisplayXP(target);
        clearInterval(intervalId);
        setPhase("done");
      }
    }, 900 / steps);
  };

  const handleCollect = async () => {
    if (isPending) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setIsPending(true);
    setPhase("collecting");
    try {
      const result = await onComplete(contract.id);
      const actualReward   = result?.reward ?? result?.xp_earned ?? contract.stake_amount ?? 0;
      const achievements   = result?.achievements_unlocked ?? [];
      const comebackReward = result?.comeback_bonus ?? 0;
      // Held until Continue rather than shown now — LootDisplay is a real
      // native Modal, and popping it up mid-reveal would cut off the XP
      // count-up animation about to start below.
      dropRef.current = result?.drop?.rarity ? result.drop : null;
      setSessionCr(result?.credits_earned ?? 0);
      setComebackCr(comebackReward);
      setUnlockedAchievements(achievements);
      // "Something extra happened" — not just the baseline reward every
      // session gets. Read straight off the server response (not the state
      // setters above, which haven't applied yet within this same function).
      setIsBigMoment(Boolean(
        result?.leveledUp || result?.skillLeveledUp ||
        comebackReward > 0 || achievements.length > 0 || neuralWindow.mult > 1
      ));
      runReveal(actualReward);
    } catch (collectError) {
      console.error("[DoneOverlay] collect failed:", collectError?.message);
      setPhase("idle");
    } finally {
      setIsPending(false);
    }
  };

  // The task is already marked SUCCESS server-side by this point (onComplete
  // already awaited it), so closing this screen doesn't need another network
  // round trip to succeed — removeContract drops it from the list locally and
  // instantly. loadContracts still runs after, but only to reconcile with the
  // server in the background (e.g. other contracts that finished meanwhile);
  // its outcome no longer gates whether this screen closes.
  const handleContinue = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    if (dropRef.current) setLoot(dropRef.current);
    removeContract(contract.id);
    loadContracts().catch(refreshError => {
      console.error("[DoneOverlay] background refresh after continue failed:", refreshError?.message);
    });
  };

  return (
    <View style={done.overlay}>
      <View style={[done.card, { borderColor: skillColor }]}>
        {phase === "done" && isBigMoment && (
          <View style={[done.glow, { backgroundColor: skillColor + CELEBRATION.glowAlpha }]} />
        )}
        {phase === "done" && isBigMoment && !reduceMotion && (
          <SparkBurst color={skillColor} celebration={CELEBRATION} />
        )}

        <View style={[done.strip, { backgroundColor: skillColor }]} />

        <Text style={[done.skillLabel, { color: skillColor }]}>
          {(contract.skill_name || "GENERAL").toUpperCase()}
        </Text>
        <Text style={done.title}>{(contract.title || "").toUpperCase()}</Text>

        {neuralWindow.isRedzone && (phase === "idle" || phase === "collecting") && (
          <View style={done.redzoneNotice}>
            <Text style={done.redzoneNoticeText}>REDZONE ACTIVE — REWARDS HALVED</Text>
          </View>
        )}

        {(phase === "revealing" || phase === "done") && (
          <>
            <View style={done.xpRow}>
              <Text style={[done.xpNum, { color: skillColor }]}>+{displayXP}</Text>
              <Text style={done.xpLabel}>XP</Text>
            </View>

            {phase === "done" && sessionCr > 0 && (
              <Text style={done.crEarned} accessibilityLabel={`${sessionCr} Credits`}>{CREDITS_ICON} +{sessionCr}</Text>
            )}

            {phase === "done" && comebackCr > 0 && (
              <Text style={done.comebackBonus}>{CREDITS_ICON} +{comebackCr} Welcome back bonus</Text>
            )}

            {phase === "done" && unlockedAchievements.map(achievement => (
              <View key={achievement.key} style={done.achievementRow}>
                <Text style={[done.achievementStar, { color: skillColor }]}>★</Text>
                <View style={done.achievementBody}>
                  <Text style={done.achievementCaption}>ACHIEVEMENT UNLOCKED</Text>
                  <Text style={[done.achievementName, { color: skillColor }]}>{achievement.title}</Text>
                </View>
                {achievement.credits > 0 && (
                  <Text style={done.achievementCredits} accessibilityLabel={`${achievement.credits} Credits`}>
                    {CREDITS_ICON} +{achievement.credits}
                  </Text>
                )}
              </View>
            ))}

            {phase === "done" && neuralWindow.label !== "STANDARD" && (
              <View style={[done.neuralBadge, {
                backgroundColor: neuralWindow.color + "18",
                borderColor:     neuralWindow.color + "45",
              }]}>
                <Text style={[done.neuralBadgeText, { color: neuralWindow.color }]}>
                  {neuralWindow.label} ×{neuralWindow.mult} APPLIED
                </Text>
              </View>
            )}
          </>
        )}

        {phase === "idle" && (
          <TouchableOpacity
            style={[done.collectBtn, { backgroundColor: skillColor }]}
            onPress={handleCollect}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Collect reward"
          >
            <Text style={done.collectText}>COLLECT REWARD →</Text>
          </TouchableOpacity>
        )}

        {phase === "collecting" && (
          <View style={[done.collectBtn, { backgroundColor: skillColor, opacity: 0.6 }]}>
            <ActivityIndicator color="#000" />
          </View>
        )}

        {phase === "done" && (
          <TouchableOpacity
            style={[done.continueBtn, { borderColor: skillColor }]}
            onPress={handleContinue}
            disabled={isLeaving}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Continue"
          >
            {isLeaving
              ? <ActivityIndicator color={skillColor} />
              : <Text style={[done.continueText, { color: skillColor }]}>CONTINUE →</Text>
            }
          </TouchableOpacity>
        )}
      </View>
    </View>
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
  const [neural,        setNeural]        = useState(getNeuralWindow);
  const [labelColor,    setLabelColor]    = useState(getSolarLabelColor);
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
        setNeural(getNeuralWindow());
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

  // Re-check neural window and solar label color every minute
  useEffect(() => {
    const id = setInterval(() => {
      setNeural(getNeuralWindow());
      setLabelColor(getSolarLabelColor());
    }, 60_000);
    return () => clearInterval(id);
  }, []);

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

  const timerColor   = isCritical ? "#ff4444" : "#ffffff";
  const progressColor = isCritical ? "#ff4444" : skillColor;

  return (
    <SafeAreaView style={styles.root}>
      {/* Skill colour ambient tint */}
      <View style={[styles.tint, { backgroundColor: skillColor, opacity: neural.isRedzone ? 0 : 0.05 }]} />
      {neural.isRedzone && <View style={styles.rezoneTint} />}

      {/* ── Header ── */}
      <View style={styles.header}>
        {/* Skill + prestige row — centred */}
        <View style={styles.skillRow}>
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
        <Text style={[styles.timerLabel, { color: isPaused ? "rgba(255,255,255,0.35)" : labelColor }]}>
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
          <Text style={[styles.dataValue, { color: skillColor }]}>+{contract.stake_amount} XP</Text>
        </View>
        <View style={styles.dataDivider} />
        <View style={styles.dataNode}>
          <Text style={styles.dataLabel}>NEURAL</Text>
          <Text style={[styles.dataValue, { color: neural.label === "PEAK" ? (accentColor || neural.color) : neural.color }]}>
            ×{neural.mult} {neural.label}
          </Text>
        </View>
        <View style={styles.dataDivider} />
        <View style={styles.dataNode}>
          <Text style={styles.dataLabel}>DURATION</Text>
          <Text style={styles.dataValue}>{duration}M</Text>
        </View>
      </View>

      {/* ── REDZONE warning ── */}
      {neural.isRedzone && (
        <View style={styles.redzoneBar}>
          <Text style={styles.redzoneText}>⚠ REDZONE ACTIVE — REWARDS HALVED</Text>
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
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: {
    flex:            1,
    backgroundColor: "transparent",
    paddingHorizontal: 24,
    paddingVertical:   16,
    gap:             24,
  },
  tint: {
    ...StyleSheet.absoluteFillObject,
  },
  rezoneTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,34,34,0.07)",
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
    color:      "rgba(255,255,255,0.25)",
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
    fontSize:      10,
    fontWeight:    "700",
    color:         "rgba(255,255,255,0.28)",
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
  pauseToggleTextDisabled: { color: "rgba(255,255,255,0.25)" },

  // ── REDZONE bar ──
  redzoneBar: {
    backgroundColor: "rgba(255,34,34,0.1)",
    borderWidth:     1,
    borderColor:     "rgba(255,34,34,0.3)",
    borderRadius:    8,
    paddingVertical: 10,
    alignItems:      "center",
  },
  redzoneText: {
    fontFamily:    FONTS.monoBold,
    fontSize:      11,
    fontWeight:    "900",
    letterSpacing: 2,
    color:         "#ff4444",
  },

  // ── Drop ──
  dropArea:   { paddingBottom: 8 },
  confirmRow: { gap: 10 },
  dropConfirmBtn: {
    backgroundColor: "rgba(255,34,68,0.12)",
    borderWidth:     1,
    borderColor:     "rgba(255,34,68,0.5)",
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
    color:         "rgba(255,255,255,0.3)",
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
    color:         "rgba(255,255,255,0.25)",
    letterSpacing: 2,
  },
});

// ── Done overlay styles ───────────────────────────────────────────────────────
const done = StyleSheet.create({
  overlay: {
    flex:           1,
    alignItems:     "center",
    justifyContent: "center",
    padding:        24,
  },
  card: {
    width:           "100%",
    maxWidth:        360,
    backgroundColor: COLORS.surface,
    borderWidth:     1,
    borderRadius:    16,
    padding:         32,
    alignItems:      "center",
    gap:             16,
    overflow:        "hidden",
  },
  glow: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
  },
  strip: {
    position:     "absolute",
    top:          0,
    left:         0,
    right:        0,
    height:       3,
    opacity:      0.8,
  },
  skillLabel: {
    fontFamily:    FONTS.monoBold,
    fontSize:      20,
    fontWeight:    "900",
    letterSpacing: 3,
  },
  title: {
    fontFamily:    FONTS.black,
    fontSize:      34,
    fontWeight:    "900",
    color:         "#ffffff",
    letterSpacing: -0.5,
    textAlign:     "center",
    lineHeight:    38,
  },
  xpRow: {
    flexDirection:  "row",
    alignItems:     "baseline",
    gap:            10,
    marginTop:      8,
  },
  xpNum: {
    fontFamily:    FONTS.black,
    fontSize:      64,
    fontWeight:    "900",
    letterSpacing: -2,
    lineHeight:    68,
  },
  xpLabel: {
    fontFamily:    FONTS.monoBold,
    fontSize:      22,
    fontWeight:    "700",
    color:         "rgba(255,255,255,0.3)",
    paddingBottom: 8,
  },
  calcLabel: {
    fontFamily:    FONTS.monoBold,
    fontSize:      11,
    fontWeight:    "900",
    letterSpacing: 2,
    color:         "rgba(255,255,255,0.3)",
  },
  redzoneNotice: {
    backgroundColor: "rgba(255,34,34,0.1)",
    borderWidth:     1,
    borderColor:     "rgba(255,34,34,0.35)",
    borderRadius:    8,
    paddingVertical:   8,
    paddingHorizontal: 16,
    alignItems:      "center",
  },
  redzoneNoticeText: {
    fontFamily:    FONTS.monoBold,
    fontSize:      11,
    fontWeight:    "900",
    letterSpacing: 2,
    color:         "#ff4444",
  },
  crEarned: {
    fontFamily:    FONTS.monoBold,
    fontSize:      18,
    fontWeight:    "700",
    color:         "#fbbf24",
    letterSpacing: 0.5,
  },
  comebackBonus: {
    fontFamily:    FONTS.monoBold,
    fontSize:      14,
    fontWeight:    "700",
    color:         "#4ade80",
    letterSpacing: 0.5,
  },
  achievementRow: {
    flexDirection:   "row",
    alignItems:      "center",
    gap:             10,
    alignSelf:       "stretch",
    marginTop:       12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.12)",
    borderRadius:    12,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  achievementStar: { fontSize: 20 },
  achievementBody: { flex: 1 },
  achievementCaption: {
    fontFamily:    FONTS.monoBold,
    fontSize:      9,
    letterSpacing: 1.6,
    color:         "rgba(255,255,255,0.45)",
  },
  achievementName: {
    fontFamily: FONTS.bold,
    fontSize:   14,
    marginTop:  2,
  },
  achievementCredits: {
    fontFamily: FONTS.monoBold,
    fontSize:   13,
    color:      "#fbbf24",
  },
  neuralBadge: {
    borderWidth:       1,
    borderRadius:      8,
    paddingVertical:   8,
    paddingHorizontal: 16,
    alignItems:        "center",
  },
  neuralBadgeText: {
    fontFamily:    FONTS.monoBold,
    fontSize:      11,
    fontWeight:    "900",
    letterSpacing: 2,
  },
  collectBtn: {
    width:           "100%",
    paddingVertical: 20,
    alignItems:      "center",
    borderRadius:    4,
    marginTop:       8,
  },
  collectText: {
    fontFamily:    FONTS.black,
    fontSize:      15,
    fontWeight:    "900",
    letterSpacing: 1.5,
    color:         "#000",
  },
  continueBtn: {
    width:             "100%",
    paddingVertical:   16,
    alignItems:        "center",
    borderRadius:      4,
    borderWidth:       1,
    marginTop:         4,
  },
  continueText: {
    fontFamily:    FONTS.black,
    fontSize:      14,
    fontWeight:    "900",
    letterSpacing: 1.5,
  },
});
