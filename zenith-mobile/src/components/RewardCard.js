import React, { useState, useEffect, useRef, useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing, ActivityIndicator } from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS, WINDOW_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { CREDITS_ICON } from "../constants/currency";
import { getNeuralWindowForContract, getNeuralWindowForMult } from "../constants/neural";
import { useReducedMotion } from "../hooks/useReducedMotion";
import SkillProgress from "./SkillProgress";
import DropReveal from "./DropReveal";
import ReflectionRow from "./ReflectionRow";

const COUNT_MS  = 500;
const EXTRAS_MS = 150;

// The one session-complete screen, used both full-screen (SessionScreen) and
// inline on the Dashboard (ContractCard). After Collect it plays a short
// sequence — XP counts up, the skill bar fills, the extras fade in, and a drop
// (if there was one) is revealed — each step starting when the one before it
// has finished. Continue appears once the whole sequence has played.
function buildSteps(result) {
  const steps = ["xp"];
  if (result.skill_progress) steps.push("skill");
  steps.push("extras");
  if (result.drop?.rarity) steps.push("drop");
  return steps;
}

// The XP number counting up with an ease-out, then a small punch when it lands.
function XpCount({ target, color, onDone }) {
  const reduceMotion = useReducedMotion();
  const counter = useRef(new Animated.Value(0)).current;
  const punch   = useRef(new Animated.Value(1)).current;
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (reduceMotion || target <= 0) { setShown(target); onDone(); return; }

    const listenerId = counter.addListener(({ value }) => setShown(Math.round(value)));
    Animated.timing(counter, {
      toValue:         target,
      duration:        COUNT_MS,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (!finished) return;
      setShown(target);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      Animated.sequence([
        Animated.timing(punch, { toValue: 1.08, duration: 90,  useNativeDriver: true }),
        Animated.timing(punch, { toValue: 1,    duration: 140, useNativeDriver: true }),
      ]).start();
      onDone();
    });

    return () => { counter.removeListener(listenerId); counter.stopAnimation(); };
  }, []);

  return (
    <View style={styles.xpRow} accessible accessibilityLabel={`${target} XP`}>
      <Animated.Text style={[styles.xpNum, { color, transform: [{ scale: punch }] }]}>+{shown}</Animated.Text>
      <Text style={styles.xpLabel}>XP</Text>
    </View>
  );
}

// The "???" shown while the server is working out the reward.
function UnknownXp({ color }) {
  const reduceMotion = useReducedMotion();
  const pulse = useRef(new Animated.Value(reduceMotion ? 0.5 : 0.25)).current;

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.8,  duration: 500, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.25, duration: 500, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <View style={styles.xpRow}>
      <Animated.Text style={[styles.xpNum, { color, opacity: pulse }]}>???</Animated.Text>
      <Text style={styles.xpLabel}>XP</Text>
    </View>
  );
}

// Credits, the welcome-back bonus and achievements, fading in together.
function Extras({ result, color, onDone }) {
  const reduceMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const achievements = result.achievements_unlocked ?? [];
  const sessionCredits = result.credits_earned ?? 0;
  const comebackCredits = result.comeback_bonus ?? 0;
  const milestoneCredits = result.skill_milestone_credits ?? 0;
  const hasContent = sessionCredits > 0 || comebackCredits > 0 || milestoneCredits > 0 || achievements.length > 0;

  useEffect(() => {
    // Nothing to show means nothing to wait for.
    if (reduceMotion || !hasContent) { onDone(); return; }
    Animated.timing(opacity, { toValue: 1, duration: EXTRAS_MS, useNativeDriver: true })
      .start(({ finished }) => { if (finished) onDone(); });
    return () => opacity.stopAnimation();
  }, []);

  if (!hasContent) return null;

  return (
    <Animated.View style={[styles.extras, { opacity }]}>
      {sessionCredits > 0 && (
        <Text style={styles.crEarned} accessibilityLabel={`${sessionCredits} Credits`}>{CREDITS_ICON} +{sessionCredits}</Text>
      )}
      {comebackCredits > 0 && (
        <Text style={styles.comebackBonus}>{CREDITS_ICON} +{comebackCredits} Welcome back bonus</Text>
      )}
      {milestoneCredits > 0 && (
        <Text style={[styles.milestoneBonus, { color }]} accessibilityLabel={`${milestoneCredits} Credits, level milestone`}>
          {CREDITS_ICON} +{milestoneCredits} Level milestone
        </Text>
      )}
      {achievements.map(achievement => (
        <View key={achievement.key} style={styles.achievementRow}>
          <Text style={[styles.achievementStar, { color }]}>★</Text>
          <View style={styles.achievementBody}>
            <Text style={styles.achievementCaption}>ACHIEVEMENT UNLOCKED</Text>
            <Text style={[styles.achievementName, { color }]}>{achievement.title}</Text>
          </View>
          {achievement.credits > 0 && (
            <Text style={styles.achievementCredits} accessibilityLabel={`${achievement.credits} Credits`}>
              {CREDITS_ICON} +{achievement.credits}
            </Text>
          )}
        </View>
      ))}
    </Animated.View>
  );
}

// onComplete(taskId) runs the real completion and resolves with the server's
// result (it throws if the completion genuinely failed). onFinished() is called
// when the player taps Continue.
export default function RewardCard({ contract, skillColor, onComplete, onFinished, onRevealed = null }) {
  const [phase,       setPhase]       = useState("idle"); // idle → collecting → revealing
  const [result,      setResult]      = useState(null);
  const [stepIndex,   setStepIndex]   = useState(0);
  const [isFinishing, setIsFinishing] = useState(false);

  const idleWindow = getNeuralWindowForContract(contract);
  // What the server actually applied (which also reflects prestige immunity),
  // not what this screen guessed before collecting.
  const appliedWindow = result?.neural_mult != null ? getNeuralWindowForMult(result.neural_mult) : idleWindow;

  const steps   = result ? buildSteps(result) : [];
  const reached = (step) => { const position = steps.indexOf(step); return position !== -1 && position <= stepIndex; };
  const isDone  = phase === "revealing" && stepIndex >= steps.length;
  const advance = useCallback(() => setStepIndex(index => index + 1), []);

  // Tells the screen holding this card that the reveal is over and Continue is
  // showing, so a screen whose card is taller than the display can scroll to it.
  useEffect(() => {
    if (isDone) onRevealed?.();
  }, [isDone]);

  const handleCollect = async () => {
    if (phase !== "idle") return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setPhase("collecting");
    try {
      const data = (await onComplete(contract.id)) ?? {};
      setResult({ ...data, reward: data.reward ?? data.xp_earned ?? contract.stake_amount ?? 0 });
      setPhase("revealing");
    } catch (collectError) {
      console.error("[RewardCard] collect failed:", collectError?.message);
      setPhase("idle");
    }
  };

  const handleContinue = () => {
    if (isFinishing) return;
    setIsFinishing(true);
    onFinished();
  };

  return (
    <View style={[styles.card, { borderColor: skillColor }]}>
      <View style={[styles.strip, { backgroundColor: skillColor }]} />

      <Text style={styles.caption}>SESSION COMPLETED!</Text>
      <Text style={styles.title} numberOfLines={2}>{(contract.title || "").toUpperCase()}</Text>

      {idleWindow.isRedzone && (phase === "idle" || phase === "collecting") && (
        <View style={styles.redzoneNotice}>
          <Text style={styles.redzoneNoticeText}>Red Zone Active — Rewards Halved</Text>
        </View>
      )}

      {phase === "collecting" && <UnknownXp color={skillColor} />}

      {phase === "revealing" && result && (
        <>
          {reached("xp") && <XpCount target={result.reward} color={skillColor} onDone={advance} />}

          {reached("xp") && appliedWindow.label !== "Standard" && (
            <View style={[styles.neuralBadge, { backgroundColor: appliedWindow.color + "18", borderColor: appliedWindow.color + "45" }]}>
              <Text style={[styles.neuralBadgeText, { color: appliedWindow.color }]}>
                {appliedWindow.label} ×{appliedWindow.mult}
              </Text>
            </View>
          )}

          {reached("skill") && (
            <SkillProgress
              skillName={result.skill_name || contract.skill_name || "General"}
              color={skillColor}
              progress={result.skill_progress}
              onDone={advance}
            />
          )}

          {reached("extras") && <Extras result={result} color={skillColor} onDone={advance} />}

          {reached("drop") && <DropReveal drop={result.drop} onDone={advance} />}
        </>
      )}

      {phase === "idle" && (
        <TouchableOpacity
          style={[styles.collectBtn, { backgroundColor: skillColor }]}
          onPress={handleCollect}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Collect reward"
        >
          <Text style={styles.collectText}>Collect reward</Text>
        </TouchableOpacity>
      )}

      {phase === "collecting" && (
        <View style={[styles.collectBtn, { backgroundColor: skillColor, opacity: 0.6 }]}>
          <ActivityIndicator color="#000" />
        </View>
      )}

      {/* The reflection row appears together with Continue, once the whole reveal
          has played, so nothing above it moves. Continue never waits on it. */}
      {isDone && (
        <View style={styles.finishBlock}>
          <ReflectionRow taskId={contract.id} skillColor={skillColor} />
          <TouchableOpacity
            style={[styles.continueBtn, { borderColor: skillColor }]}
            onPress={handleContinue}
            disabled={isFinishing}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Continue"
          >
            {isFinishing
              ? <ActivityIndicator color={skillColor} />
              : <Text style={[styles.continueText, { color: skillColor }]}>Continue</Text>
            }
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width:           "100%",
    maxWidth:        360,
    alignSelf:       "center",
    backgroundColor: COLORS.surface,
    borderWidth:     1,
    borderRadius:    16,
    // Kept compact on purpose: the whole reveal, the reflection row and Continue must
    // fit on one screen, because a card taller than the display makes the player scroll
    // just to dismiss it. Every gap here is part of that height.
    padding:         20,
    paddingTop:      22,
    alignItems:      "center",
    gap:             10,
    overflow:        "hidden",
  },
  strip: {
    position: "absolute",
    top:      0,
    left:     0,
    right:    0,
    height:   3,
    opacity:  0.8,
  },
  caption: {
    fontFamily:    FONTS.monoBold,
    fontSize:      11,
    letterSpacing: 2.5,
    color:         "rgba(255,255,255,0.55)",
  },
  title: {
    fontFamily:    FONTS.bold,
    fontSize:      20,
    color:         COLORS.text,
    letterSpacing: 0.5,
    textAlign:     "center",
    lineHeight:    26,
  },

  xpRow:  { flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: 4 },
  xpNum: {
    fontFamily:    FONTS.black,
    fontSize:      60,
    fontWeight:    "900",
    letterSpacing: -2,
    lineHeight:    64,
  },
  xpLabel: { fontFamily: FONTS.monoBold, fontSize: 22, color: "rgba(255,255,255,0.55)", paddingBottom: 8 },

  redzoneNotice: {
    backgroundColor:   "rgba(255,59,59,0.1)",
    borderWidth:       1,
    borderColor:       "rgba(255,59,59,0.35)",
    borderRadius:      8,
    paddingVertical:   8,
    paddingHorizontal: 16,
    alignItems:        "center",
  },
  redzoneNoticeText: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 2, color: WINDOW_COLORS.redZone },
  neuralBadge: {
    borderWidth:       1,
    borderRadius:      8,
    paddingVertical:   5,
    paddingHorizontal: 12,
    alignItems:        "center",
  },
  neuralBadgeText: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 2 },

  extras:        { alignSelf: "stretch", alignItems: "center", gap: 10 },
  crEarned:      { fontFamily: FONTS.monoBold, fontSize: 18, color: COLORS.gold, letterSpacing: 0.5 },
  milestoneBonus: { fontFamily: FONTS.monoBold, fontSize: 14, letterSpacing: 0.5 },
  comebackBonus: { fontFamily: FONTS.monoBold, fontSize: 14, color: COLORS.green, letterSpacing: 0.5 },
  achievementRow: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               10,
    alignSelf:         "stretch",
    paddingVertical:   10,
    paddingHorizontal: 14,
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.12)",
    borderRadius:      12,
    backgroundColor:   "rgba(255,255,255,0.05)",
  },
  achievementStar:    { fontSize: 20 },
  achievementBody:    { flex: 1 },
  achievementCaption: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1.6, color: "rgba(255,255,255,0.55)" },
  achievementName:    { fontFamily: FONTS.bold, fontSize: 14, marginTop: 2 },
  achievementCredits: { fontFamily: FONTS.monoBold, fontSize: 13, color: COLORS.gold },

  collectBtn: {
    width:           "100%",
    paddingVertical: 20,
    alignItems:      "center",
    borderRadius:    4,
    marginTop:       4,
  },
  collectText: {
    fontFamily:    FONTS.black,
    fontSize:      15,
    fontWeight:    "900",
    letterSpacing: 1.5,
    color:         "#030712",
    textTransform: "uppercase",
  },
  finishBlock: { alignSelf: "stretch", gap: 12 },
  continueBtn: {
    width:           "100%",
    paddingVertical: 16,
    alignItems:      "center",
    borderRadius:    4,
    borderWidth:     1,
    marginTop:       4,
  },
  continueText: {
    fontFamily:    FONTS.black,
    fontSize:      14,
    fontWeight:    "900",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
});
