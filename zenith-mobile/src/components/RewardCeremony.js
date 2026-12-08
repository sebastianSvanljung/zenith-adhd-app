import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, Animated, Easing,
  ActivityIndicator, AccessibilityInfo, findNodeHandle, useWindowDimensions,
} from "react-native";
import Svg, { Defs, RadialGradient, Stop, Circle } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";
import { RARITY_COLORS, rarityKeyOf } from "../constants/loot";
import { getNeuralWindowForContract, getNeuralWindowForMult } from "../constants/neural";
import {
  CEREMONY_TIMING, weightTierFor, recognitionLine, buildLedgerRows, spokenSummary,
} from "../constants/rewardCeremony";
import { useReducedMotion } from "../hooks/useReducedMotion";
import Arrival from "./Arrival";
import DropReveal from "./DropReveal";
import ReflectionRow from "./ReflectionRow";
import RewardLedger from "./RewardLedger";
import SkillIcon from "./SkillIcon";

// The seal is the centrepiece of the waiting screen, so it is big, and the zone it
// sits in is tall enough to put it near the middle of the display. A small ring
// in a short zone left the middle of the screen as empty sky.
const SEAL_SIZE = 128;
const SEAL_ICON_SIZE = 52;
const HERO_HEIGHT = 190;
const BLOOM_SIZE = 340;
// Of the screen's height, above the title block. With the button right under the
// ring, the whole group is about 400 pt tall. Measured on a real phone, 19% put the
// group's centre at 45% of the screen with a third of it empty below, so 24% puts
// the centre at 50%.
const TOP_PADDING_SHARE = 0.24;
// Once the result is in the group moves up to make room, further when there is loot.
const REVEAL_TOP_SHARE = { withDrop: 0.04, withoutDrop: 0.09 };
const REVEAL_HERO_HEIGHT = { withDrop: 96, withoutDrop: 150 };
const MOVE_UP_MS = 300;
const BUTTON_HEIGHT = 56;
const COLUMN_MAX_WIDTH = 420;

const BLOOM_AT_COUNT_END = 0.38;
const BLOOM_UNDER_REDUCED_MOTION = 0.30;
const SEAL_CHARGE_SCALE = 0.94;
const SEAL_CHARGE_MS = 160;
const SEAL_FADE_MS = 180;
const NUMBER_FADE_MS = 200;

// How much the rest of the screen dims while a rare-or-better drop builds
// suspense, so the sealed box is the only thing worth looking at, and how bright
// the whole-screen flash is when an epic-or-better drop opens.
const SPOTLIGHT_RARITIES = new Set(["rare", "epic", "legendary", "mythic"]);
const DIMMED_OPACITY = 0.6;
const SKY_FLASH_PEAK = { epic: 0.10, legendary: 0.14, mythic: 0.18 };

// The server can answer a tap a moment before it agrees the session is over,
// when the phone's clock runs a little ahead. The screen waits that long, plus
// this margin, and asks once more.
const CLOCK_SKEW_MARGIN_MS = 500;

// A soft dark shadow on the letters themselves, in place of a dark panel behind
// them, so text stays readable over a bright sky or the sun without any shape
// showing. It is not a measured contrast figure the way the ledger panel is.


const wait = (milliseconds) => new Promise(resolve => setTimeout(resolve, milliseconds));

function serverAnswerOf(error) {
  return error?.response?.data?.error ?? null;
}

function landingHapticStyle(landingHaptic) {
  return landingHaptic === "medium"
    ? Haptics.ImpactFeedbackStyle.Medium
    : Haptics.ImpactFeedbackStyle.Light;
}

// The XP number counting up with an ease-out, then a small punch when it lands.
// How long the count takes and how firm the landing feels both come from the
// session's weight tier. `skipped` jumps to the final number.
function XpCount({ target, countMs, landingHaptic, skipped, onDone }) {
  const reduceMotion = useReducedMotion();
  const counter = useRef(new Animated.Value(0)).current;
  const punch   = useRef(new Animated.Value(1)).current;
  const [shown, setShown] = useState(0);
  const hasLanded = useRef(false);

  const land = (withPunch) => {
    if (hasLanded.current) return;
    hasLanded.current = true;
    setShown(target);
    if (withPunch) {
      Haptics.impactAsync(landingHapticStyle(landingHaptic));
      Animated.sequence([
        Animated.timing(punch, { toValue: 1.08, duration: 90,  useNativeDriver: true }),
        Animated.timing(punch, { toValue: 1,    duration: 140, useNativeDriver: true }),
      ]).start();
    }
    onDone();
  };

  useEffect(() => {
    if (reduceMotion || target <= 0) { land(false); return; }

    const listenerId = counter.addListener(({ value }) => setShown(Math.round(value)));
    Animated.timing(counter, {
      toValue:         target,
      duration:        countMs,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => { if (finished) land(true); });

    return () => { counter.removeListener(listenerId); counter.stopAnimation(); };
  }, [reduceMotion]);

  useEffect(() => {
    if (!skipped) return;
    counter.stopAnimation();
    land(false);
  }, [skipped]);

  return (
    <Animated.View
      style={[styles.xpRow, { transform: [{ scale: punch }] }]}
      accessible
      accessibilityLabel={`${target} XP`}
    >
      <Text style={styles.xpNumber} numberOfLines={1} adjustsFontSizeToFit>+{shown}</Text>
      <Text style={styles.xpLabel}>XP</Text>
    </Animated.View>
  );
}

// One of the two big buttons at the bottom of the screen. "solid" is the
// skill-coloured main action; "quiet" is the dark pill for Skip and for the
// disabled "Counting…" state.
/**
 * @param {{
 *   label: string,
 *   onPress: () => void,
 *   tone: "solid" | "quiet",
 *   color?: string,
 *   disabled?: boolean,
 *   busy?: boolean,
 *   accessibilityLabel?: string,
 *   buttonRef?: React.Ref<import("react-native").HostInstance> | null,
 * }} props
 */
function ActionButton({ label, onPress, tone, color, disabled = false, busy = false, accessibilityLabel, buttonRef = null }) {
  const isSolid = tone === "solid";
  return (
    <TouchableOpacity
      ref={buttonRef}
      style={[styles.button, isSolid ? { backgroundColor: color } : styles.buttonQuiet, disabled && styles.buttonDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
    >
      {busy
        ? <ActivityIndicator color={isSolid ? COLORS.onAccent : COLORS.text} />
        : <Text style={[styles.buttonText, isSolid ? styles.buttonTextOnSolid : styles.buttonTextOnQuiet]}>{label}</Text>}
    </TouchableOpacity>
  );
}

// The session-complete screen. It starts as an invitation (the sky tinted in the
// skill's colour, a sealed ring, one button), turns into the reward the moment
// the server answers, and ends on Continue.
//
//   idle → collecting → revealing        (the collect worked)
//   idle → collecting → failed → ...     (it did not; the person can try again)
//
// The tap stays on purpose. It is the real server transaction that decides the
// XP, the drop and the streak, so a person is always looking when the result
// lands. The animation around the tap is what turns that wait into the start of
// the moment, instead of a spinner on a form button.
//
// onComplete(taskId) runs the real completion and resolves with the server's
// result (it throws if the completion genuinely failed). onFinished() is called
// when the player taps Continue.
export default function RewardCeremony({ contract, skillColor, onComplete, onFinished }) {
  const reduceMotion = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();

  const [phase,       setPhase]       = useState("idle");
  const [failure,     setFailure]     = useState(null);   // "network" | "alreadyCollected"
  const [result,      setResult]      = useState(null);
  const [skipped,     setSkipped]     = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [finished,    setFinished]    = useState({ xp: false, ledger: false, drop: false });
  const [flashColor,  setFlashColor]  = useState(null);
  const [sealGone,    setSealGone]    = useState(false);

  const duration     = Number(contract.duration_minutes || 30);
  const skillName    = result?.skill_name || contract.skill_name || "General";
  const idleWindow   = getNeuralWindowForContract(contract);
  // What the server actually applied (which also reflects prestige immunity),
  // not what this screen guessed before collecting.
  const appliedWindow = result?.neural_mult != null ? getNeuralWindowForMult(result.neural_mult) : idleWindow;
  const isFirstSession = Boolean(result?.first_session);
  const tier = weightTierFor(result?.credited_minutes ?? duration, {
    isRedzone: appliedWindow.isRedzone, isFirstSession,
  });

  const ledgerRows = result ? buildLedgerRows(result) : [];
  const hasLedger  = ledgerRows.length > 0;
  const hasDrop    = Boolean(result?.drop?.rarity);

  // XP, then the drop, then the ledger, then the rating: each is added below the last,
  // so nothing that has appeared is pushed out of place.
  const dropSettled = !hasDrop || finished.drop;
  const showDrop   = phase === "revealing" && hasDrop && finished.xp;
  const showLedger = phase === "revealing" && hasLedger && finished.xp && dropSettled;
  const isDone     = phase === "revealing" && finished.xp && dropSettled && (finished.ledger || !hasLedger);
  const revealLayout = hasDrop ? "withDrop" : "withoutDrop";

  const markFinished = useCallback((stepName) => {
    setFinished(previous => (previous[stepName] ? previous : { ...previous, [stepName]: true }));
  }, []);
  const onXpDone     = useCallback(() => markFinished("xp"), [markFinished]);
  const onLedgerDone = useCallback(() => markFinished("ledger"), [markFinished]);
  const onDropDone   = useCallback(() => markFinished("drop"), [markFinished]);

  // Everything below animates on the native thread (opacity and transform only).
  const sealScale     = useRef(new Animated.Value(1)).current;
  const sealOpacity   = useRef(new Animated.Value(1)).current;
  // The glow behind the ring is on from the start, so the waiting screen already
  // carries the skill's colour before anything is tapped.
  const bloomOpacity  = useRef(new Animated.Value(CEREMONY_TIMING.bloomIdle)).current;
  const bloomScale    = useRef(new Animated.Value(1)).current;
  const releaseRing   = useRef(new Animated.Value(0)).current;
  const numberOpacity = useRef(new Animated.Value(0)).current;
  const numberScale   = useRef(new Animated.Value(0.92)).current;
  const spotlight     = useRef(new Animated.Value(1)).current;
  const skyFlash      = useRef(new Animated.Value(0)).current;
  const glide         = useRef(new Animated.Value(0)).current;

  const scrollRef   = useRef(null);
  const continueRef = useRef(null);
  const isDoneRef   = useRef(false);
  isDoneRef.current = isDone;

  // ── Beat 2: the tap charges the seal ──────────────────────────────────────
  // The ring tightens and a glow fades up behind it. If the server is slow the
  // glow breathes, which says "working" without a spinner.
  useEffect(() => {
    if (phase !== "collecting") return;
    if (reduceMotion) { bloomOpacity.setValue(CEREMONY_TIMING.bloomCharged); return; }

    let breathing = null;
    Animated.parallel([
      Animated.timing(sealScale, { toValue: SEAL_CHARGE_SCALE, duration: SEAL_CHARGE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(bloomOpacity, { toValue: CEREMONY_TIMING.bloomCharged, duration: 300, useNativeDriver: true }),
    ]).start(({ finished: chargeFinished }) => {
      if (!chargeFinished) return;
      breathing = Animated.loop(Animated.sequence([
        Animated.timing(bloomOpacity, { toValue: BLOOM_AT_COUNT_END, duration: 350, useNativeDriver: true }),
        Animated.timing(bloomOpacity, { toValue: CEREMONY_TIMING.bloomCharged, duration: 350, useNativeDriver: true }),
      ]));
      breathing.start();
    });

    return () => { breathing?.stop(); sealScale.stopAnimation(); bloomOpacity.stopAnimation(); };
  }, [phase, reduceMotion]);

  // A collect that did not go through puts the seal back, ready for another try.
  useEffect(() => {
    if (phase !== "failed") return;
    Animated.parallel([
      Animated.timing(sealScale, { toValue: 1, duration: SEAL_CHARGE_MS, useNativeDriver: true }),
      Animated.timing(bloomOpacity, { toValue: CEREMONY_TIMING.bloomIdle, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [phase]);

  // ── Beat 3: the answer arrives and the seal releases ──────────────────────
  // One ring leaves the seal, the seal gives way to the number, and the glow
  // grows over exactly as long as the count takes, so a single event drives both.
  useEffect(() => {
    if (phase !== "revealing") return;

    if (reduceMotion) {
      sealOpacity.setValue(0);
      numberOpacity.setValue(1);
      numberScale.setValue(1);
      bloomOpacity.setValue(BLOOM_UNDER_REDUCED_MOTION);
      bloomScale.setValue(1);
      setSealGone(true);
      return;
    }

    Animated.timing(sealOpacity, { toValue: 0, duration: SEAL_FADE_MS, useNativeDriver: true })
      .start(() => setSealGone(true));
    releaseRing.setValue(0);
    Animated.parallel([
      Animated.timing(releaseRing,   { toValue: 1, duration: CEREMONY_TIMING.releaseRingMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(numberOpacity, { toValue: 1, duration: NUMBER_FADE_MS, useNativeDriver: true }),
      Animated.timing(numberScale,   { toValue: 1, duration: NUMBER_FADE_MS, useNativeDriver: true }),
      Animated.timing(bloomOpacity,  { toValue: BLOOM_AT_COUNT_END, duration: tier.countMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(bloomScale,    { toValue: 1.1, duration: tier.countMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [phase, reduceMotion]);

  // The layout moves up at once; this starts the content where it was and glides it
  // into place. LayoutAnimation is no good here: it undoes the seal's fade.
  useLayoutEffect(() => {
    if (phase !== "revealing" || reduceMotion) return;
    glide.setValue(Math.round(windowHeight * (TOP_PADDING_SHARE - REVEAL_TOP_SHARE[revealLayout])));
    Animated.timing(glide, { toValue: 0, duration: MOVE_UP_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: true }).start();
  }, [phase]);

  // Skip: put every animation that is still running on its final frame.
  useEffect(() => {
    if (!skipped) return;
    [releaseRing, sealOpacity, numberOpacity, numberScale, bloomOpacity, bloomScale, glide].forEach(value => value.stopAnimation());
    glide.setValue(0);
    setSealGone(true);
    releaseRing.setValue(1);
    sealOpacity.setValue(0);
    numberOpacity.setValue(1);
    numberScale.setValue(1);
    bloomOpacity.setValue(BLOOM_AT_COUNT_END);
    bloomScale.setValue(1.1);
  }, [skipped]);

  // A screen reader hears the result once; nobody can follow a count by ear.
  useEffect(() => {
    if (phase === "revealing" && result) {
      AccessibilityInfo.announceForAccessibility(spokenSummary(result, skillName));
    }
  }, [phase]);

  // Continue is the one thing left to do, so the screen reader goes straight to it.
  useEffect(() => {
    if (!isDone) return;
    const handle = findNodeHandle(continueRef.current);
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }, [isDone]);

  // On a short phone the drop starts below the fold, so bring it into view as it appears.
  useEffect(() => {
    if (showDrop) setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
  }, [showDrop]);

  // ── Beat 4: around the drop ───────────────────────────────────────────────
  const handleDropSuspense = (rarityKey) => {
    if (reduceMotion || !SPOTLIGHT_RARITIES.has(rarityKey)) return;
    Animated.timing(spotlight, { toValue: DIMMED_OPACITY, duration: 200, useNativeDriver: true }).start();
  };

  const handleDropFlip = (rarityKey) => {
    if (reduceMotion) return;
    if (SPOTLIGHT_RARITIES.has(rarityKey)) {
      Animated.timing(spotlight, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    }
    const flashPeak = SKY_FLASH_PEAK[rarityKey];
    if (flashPeak) {
      setFlashColor(RARITY_COLORS[rarityKey]);
      Animated.sequence([
        Animated.timing(skyFlash, { toValue: flashPeak, duration: 120, useNativeDriver: true }),
        Animated.timing(skyFlash, { toValue: 0, duration: 480, useNativeDriver: true }),
      ]).start();
    }
  };

  // ── The collect itself ────────────────────────────────────────────────────
  // The server answer is held back until the charge beat has had time to read,
  // so a fast reply does not skip straight past it.
  const collectOnce = async () => {
    const [data] = await Promise.all([
      onComplete(contract.id),
      wait(reduceMotion ? 0 : CEREMONY_TIMING.chargeFloorMs),
    ]);
    return data ?? {};
  };

  const collectReward = async () => {
    try {
      return await collectOnce();
    } catch (firstError) {
      if (serverAnswerOf(firstError) !== "TASK_NOT_YET_COMPLETE") throw firstError;
      const secondsRemaining = Number(firstError.response.data.seconds_remaining) || 0;
      await wait(secondsRemaining * 1000 + CLOCK_SKEW_MARGIN_MS);
      return collectOnce();
    }
  };

  const handleCollect = async () => {
    if (phase === "collecting" || phase === "revealing") return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setFailure(null);
    setPhase("collecting");
    try {
      const data = await collectReward();
      setResult({ ...data, reward: data.reward ?? data.xp_earned ?? contract.stake_amount ?? 0 });
      setPhase("revealing");
    } catch (collectError) {
      console.error("[RewardCeremony] collect failed:", collectError?.message);
      setFailure(serverAnswerOf(collectError) === "TASK_ALREADY_COMPLETED" ? "alreadyCollected" : "network");
      setPhase("failed");
    }
  };

  const handleSkip = () => {
    Haptics.selectionAsync();
    setSkipped(true);
  };

  const handleContinue = () => {
    if (isFinishing) return;
    setIsFinishing(true);
    onFinished();
  };

  const continueButton = (
    <ActionButton
      label="Continue"
      tone="solid"
      color={skillColor}
      onPress={handleContinue}
      busy={isFinishing}
      disabled={isFinishing}
      buttonRef={continueRef}
    />
  );

  // ── The action right under the ring ───────────────────────────────────────
  // Until the result is in there is exactly one thing to do, so its button sits
  // under the ring it belongs to instead of at the far edge of the screen. The
  // slot is empty once the reveal starts; Skip and Continue take over at the bottom.
  function renderAction() {
    if (phase === "idle") {
      return <ActionButton label="Collect reward" tone="solid" color={skillColor} onPress={handleCollect} />;
    }
    if (phase === "collecting") {
      return <ActionButton label="Counting…" tone="quiet" disabled onPress={() => {}} />;
    }
    if (phase === "failed" && failure === "alreadyCollected") {
      return (
        <>
          <Text style={styles.actionNote}>Already collected, your rewards are in</Text>
          {continueButton}
        </>
      );
    }
    if (phase === "failed") {
      return (
        <>
          <Text style={styles.actionNote}>Couldn't reach the server. Tap to try again</Text>
          <ActionButton label="Try again" tone="solid" color={skillColor} onPress={handleCollect} />
        </>
      );
    }
    return null;
  }

  // ── The bottom of the screen, once the result is in ───────────────────────
  // Skip while the reveal plays, then Continue once all of it has.
  function renderFooter() {
    if (phase !== "revealing") return null;
    if (isDone) {
      return (
        <Arrival rise={0} duration={180} style={styles.footerFill}>
          {continueButton}
        </Arrival>
      );
    }
    return skipped
      ? <View style={styles.buttonPlaceholder} />
      : <ActionButton label="Skip" accessibilityLabel="Skip animation" tone="quiet" onPress={handleSkip} />;
  }

  const releaseRingScale   = releaseRing.interpolate({ inputRange: [0, 1], outputRange: [SEAL_CHARGE_SCALE, tier.ringGrowth] });
  const releaseRingOpacity = releaseRing.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] });

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, {
          paddingTop: Math.round(windowHeight * (phase === "revealing" ? REVEAL_TOP_SHARE[revealLayout] : TOP_PADDING_SHARE)),
        }]}
        showsVerticalScrollIndicator={false}
        // "handled" so the first tap on a rating isn't spent only on dismissing the
        // keyboard; the inset keeps the note field visible above the keyboard.
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        onContentSizeChange={() => { if (isDoneRef.current) scrollRef.current?.scrollToEnd({ animated: true }); }}
      >
        <Animated.View style={[styles.column, { opacity: spotlight, transform: [{ translateY: glide }] }]}>
          {/* ── Beat 1: the title block arrives in order ── */}
          {/* No dark panel or glow behind the text: it sits straight on the sky, with a
              soft shadow on the letters themselves for readability. */}
          <View style={styles.heroBlock}>
            <Arrival delay={CEREMONY_TIMING.arrivalStepMs * 1} style={styles.centered}>
              <Text style={styles.title} numberOfLines={2}>{(contract.title || "").toUpperCase()}</Text>
            </Arrival>
            <Arrival delay={CEREMONY_TIMING.arrivalStepMs * 3} rise={0} duration={280} style={styles.centered}>
              <Text style={styles.recognition}>{recognitionLine(duration, isFirstSession)}</Text>
            </Arrival>
          </View>

          <View style={[styles.hero, phase === "revealing" && { height: REVEAL_HERO_HEIGHT[revealLayout] }]}>
            <Animated.View
              pointerEvents="none"
              style={[styles.bloom, { opacity: bloomOpacity, transform: [{ scale: bloomScale }] }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Svg width={BLOOM_SIZE} height={BLOOM_SIZE}>
                <Defs>
                  <RadialGradient id="rewardBloom" cx="50%" cy="50%" rx="50%" ry="50%">
                    <Stop offset="0" stopColor={skillColor} stopOpacity={1} />
                    <Stop offset="1" stopColor={skillColor} stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Circle cx={BLOOM_SIZE / 2} cy={BLOOM_SIZE / 2} r={BLOOM_SIZE / 2} fill="url(#rewardBloom)" />
              </Svg>
            </Animated.View>

            {phase === "revealing" && !reduceMotion && (
              <Animated.View
                pointerEvents="none"
                style={[styles.releaseRing, { borderColor: skillColor, opacity: releaseRingOpacity, transform: [{ scale: releaseRingScale }] }]}
              />
            )}

            {/* The seal: a ring and the skill's icon. Decoration only; the button is the only control. */}
            {!sealGone && (
              <Animated.View
                testID="reward-seal"
                style={[styles.seal, { borderColor: skillColor, opacity: sealOpacity, transform: [{ scale: sealScale }] }]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <SkillIcon skill={contract.skill_name} size={SEAL_ICON_SIZE} color={skillColor} />
              </Animated.View>
            )}

            {phase === "revealing" && result && (
              <Animated.View style={[styles.numberHolder, { opacity: numberOpacity, transform: [{ scale: numberScale }] }]}>
                <XpCount
                  target={result.reward}
                  countMs={tier.countMs}
                  landingHaptic={tier.landingHaptic}
                  skipped={skipped}
                  onDone={onXpDone}
                />
              </Animated.View>
            )}
          </View>

          {/* One slot for the Red Zone warning before collecting and the Neural Clock
              badge after it. The ledger below arrives invisible, so a badge appearing
              here never visibly moves anything. */}
          <View style={styles.badgeSlot}>
            {(phase === "idle" || phase === "collecting" || phase === "failed") && idleWindow.isRedzone && (
              <View style={styles.redzoneNotice}>
                <Text style={styles.redzoneNoticeText}>Red Zone Active — Rewards Halved</Text>
              </View>
            )}
            {phase === "revealing" && appliedWindow.label !== "Standard" && (
              <Arrival rise={0} duration={150} instant={skipped}>
                <View style={[styles.neuralBadge, { borderColor: appliedWindow.color }]}>
                  <View style={[styles.neuralDot, { backgroundColor: appliedWindow.color }]} />
                  <Text style={styles.neuralBadgeText}>{appliedWindow.label} ×{appliedWindow.mult}</Text>
                </View>
              </Arrival>
            )}
          </View>

          {/* ── Beat 1, last item: the button arrives right under the ring ── */}
          {phase !== "revealing" && (
            <Arrival delay={CEREMONY_TIMING.arrivalStepMs * 4} style={styles.actionSlot}>
              {renderAction()}
            </Arrival>
          )}
        </Animated.View>

        {/* ── Beat 4: the drop, on its own card so the emblem keeps its contrast ── */}
        {showDrop && (
          <View style={[styles.dropStage, { borderColor: RARITY_COLORS[rarityKeyOf(result.drop)] ?? RARITY_COLORS.common }]}>
            <DropReveal
              drop={result.drop}
              onDone={onDropDone}
              onSuspenseStart={handleDropSuspense}
              onFlip={handleDropFlip}
              skipSuspense={skipped}
            />
          </View>
        )}

        {/* ── Beat 5: the ledger, then the rating ── */}
        {showLedger && (
          <View style={styles.below}>
            <RewardLedger
              rows={ledgerRows}
              skillName={skillName}
              skillColor={skillColor}
              skillProgress={result.skill_progress}
              skipped={skipped}
              onDone={onLedgerDone}
            />
          </View>
        )}
        {isDone && (
          <View style={[styles.below, styles.ratingCard]}>
            <ReflectionRow taskId={contract.id} skillColor={skillColor} />
          </View>
        )}
      </ScrollView>

      {phase === "revealing" && <View style={styles.footer}>{renderFooter()}</View>}

      {flashColor && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: flashColor, opacity: skyFlash }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, alignSelf: "stretch" },
  scroll: { flex: 1 },
  // Top-anchored with a fixed top padding, not centred by the layout engine: the
  // title block sits where it will always sit, so the things that grow in below
  // it (the ledger) never push it around.
  scrollContent: { paddingHorizontal: 20, paddingBottom: 16, alignItems: "center" },
  column:  { width: "100%", maxWidth: COLUMN_MAX_WIDTH, gap: 8, alignItems: "center" },

  heroBlock: { alignItems: "center", gap: 10 },
  centered:  { alignItems: "center", gap: 6 },
  title: {
    fontFamily:    FONTS.black,
    fontSize:      26,
    lineHeight:    30,
    letterSpacing: -0.5,
    color:         COLORS.text,
    textAlign:     "center",
  },
  recognition: {
    fontFamily: FONTS.semiBold,
    fontSize:   15,
    color:      "rgba(255,255,255,0.8)",
    textAlign:  "center",
  },

  hero:  { width: "100%", height: HERO_HEIGHT, alignItems: "center", justifyContent: "center" },
  bloom: { position: "absolute" },
  seal: {
    position:        "absolute",
    width:           SEAL_SIZE,
    height:          SEAL_SIZE,
    borderRadius:    SEAL_SIZE / 2,
    borderWidth:     2,
    backgroundColor: COLORS.surface,
    alignItems:      "center",
    justifyContent:  "center",
  },
  releaseRing: {
    position:     "absolute",
    width:        SEAL_SIZE,
    height:       SEAL_SIZE,
    borderRadius: SEAL_SIZE / 2,
    borderWidth:  2,
  },
  numberHolder: { position: "absolute", alignItems: "center", justifyContent: "center" },
  xpRow:    { flexDirection: "row", alignItems: "baseline", gap: 10 },
  xpNumber: { fontFamily: FONTS.black, fontSize: 60, lineHeight: 66, letterSpacing: -2, color: COLORS.text },
  xpLabel:  { fontFamily: FONTS.monoBold, fontSize: 22, color: "rgba(255,255,255,0.8)", paddingBottom: 8 },

  badgeSlot: { alignItems: "center", justifyContent: "center" },
  redzoneNotice: {
    backgroundColor:   "rgba(255,59,59,0.1)",
    borderWidth:       1,
    borderColor:       "rgba(255,59,59,0.35)",
    borderRadius:      RADIUS.small,
    paddingVertical:   6,
    paddingHorizontal: 14,
  },
  redzoneNoticeText: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 2, color: COLORS.text },
  // White text with a coloured dot and border: the coloured words failed contrast
  // on the brightest skies (violet 3.16:1, red 3.54:1), and the label carries the
  // meaning on its own, so colour only decorates.
  neuralBadge: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               8,
    borderWidth:       1,
    borderRadius:      RADIUS.small,
    paddingVertical:   5,
    paddingHorizontal: 12,
    backgroundColor:   SURFACE.ceremony,
  },
  neuralDot:       { width: 8, height: 8, borderRadius: 4 },
  neuralBadgeText: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 2, color: COLORS.text },

  dropStage: {
    width:           "100%",
    maxWidth:        COLUMN_MAX_WIDTH,
    marginTop:       10,
    backgroundColor: COLORS.surface,
    borderWidth:     1,
    borderRadius:    RADIUS.large,
    padding:         10,
    alignItems:      "center",
  },

  below: { width: "100%", maxWidth: COLUMN_MAX_WIDTH, marginTop: 10 },
  ratingCard: {
    backgroundColor:   SURFACE.ceremony,
    borderWidth:       1,
    borderColor:       SURFACE.cardBorder,
    borderRadius:      RADIUS.large,
    paddingHorizontal: 16,
    paddingVertical:   12,
  },

  // The button that waits right under the ring, before the result is in.
  actionSlot: { alignSelf: "stretch", gap: 10, marginTop: 8 },
  actionNote: {
    fontFamily: FONTS.semiBold,
    fontSize:   13,
    color:      COLORS.text,
    textAlign:  "center",
  },

  // Pinned to the bottom, in thumb reach, with the wash glowing behind it.
  footer: {
    width:             "100%",
    maxWidth:          COLUMN_MAX_WIDTH,
    alignSelf:         "center",
    paddingHorizontal: 20,
    paddingBottom:     16,
    gap:               10,
  },
  footerFill: { alignSelf: "stretch" },
  button: {
    height:         BUTTON_HEIGHT,
    alignSelf:      "stretch",
    borderRadius:   RADIUS.medium,
    alignItems:     "center",
    justifyContent: "center",
  },
  buttonQuiet:       { backgroundColor: SURFACE.readable, borderWidth: 1, borderColor: SURFACE.cardBorder },
  buttonDisabled:    { opacity: 0.75 },
  buttonPlaceholder: { height: BUTTON_HEIGHT },
  buttonText: {
    fontFamily:    FONTS.black,
    fontSize:      15,
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  buttonTextOnSolid: { color: COLORS.onAccent },
  buttonTextOnQuiet: { color: COLORS.text },
});
