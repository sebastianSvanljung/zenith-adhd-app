import React, { useEffect, useRef, useState } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from "react-native";
import Svg, { Ellipse } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { useAudioPlayer } from "expo-audio";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import SkillIcon from "./SkillIcon";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { CREDITS_ICON } from "../constants/currency";
import { shareViewAsImage } from "../utils/shareCard";
import SparkBurst from "./SparkBurst";

// Prestige (a skill hitting level 99) is the single rarest thing the app can show
// someone — rarer than a Mythic drop, which anyone can roll on any session. This
// screen is built to read as bigger than that: everything below is sized past the
// Mythic numbers in DropReveal.js (22 sparks vs. Mythic's 14, three haptic pulses
// vs. two, a longer suspense build), plus two things loot doesn't do at all — a
// full-screen color flash at the reveal instant, and shockwave rings behind the
// number. No new dependency: same Animated/expo-haptics/expo-audio this app
// already ships.
const CHARGE_MS   = 1300; // longer than Mythic's 1000ms suspense — this is the bigger moment
const STAGE_SIZE   = 176; // the ring/spark/numeral stage, same pattern as DropReveal's stage
const RING_SIZE     = 96;
const BURST = { sparkCount: 22, sparkDistance: 140, burstDuration: 1050 };
// Three Heavy impacts, one more than Mythic's two, in ms after the reveal. They sit on
// the beats of the sound, whose loudest moment is the reveal itself.
const HAPTIC_PULSE_DELAYS_MS = [340, 680, 1000];
// The sound is loudest 1.09 s in, so it starts this long after the card opens and
// peaks at the reveal (CHARGE_MS later than the open).
const SOUND_STARTS_AFTER_MS = 210;
const ROW_STAGGER_MS = 140;
const ROW_FADE_MS    = 260;
const CREDIT_COUNT_MS = 650;

// The laurel wreath behind the numeral. A bare "I" (prestige level 1) has
// almost no visual mass in a 176px stage — the lowest-count prestige is also
// the most emotionally loaded one, first time anyone sees this screen. The
// wreath gives the stage constant weight that doesn't depend on how many
// strokes the numeral itself happens to have. Built from flat leaf shapes
// swept along two mirrored arcs rather than a traced illustration, so the
// same wreath renders correctly behind "I" or "XII" with no per-level art.
const WREATH_SIZE     = STAGE_SIZE;
const WREATH_LEAVES    = 7;
const WREATH_START_DEG = 258; // just past bottom-center
const WREATH_END_DEG   = 112; // short of top-center — open at the top, like a real wreath
const WREATH_R_OUTER    = WREATH_SIZE * 0.46;
const WREATH_R_INNER    = WREATH_SIZE * 0.40;

// Prestige's own sound: the Mythic loot sound followed by a longer, softer ring.
// Its first 1.1 s are the Mythic sound, so the loudest moment is the same.
const PRESTIGE_SOUND = require("../../assets/prestige-sound.wav");

function toRoman(number) {
  const romanValues  = [1000,900,500,400,100,90,50,40,10,9,5,4,1];
  const romanSymbols = ["M","CM","D","CD","C","XC","L","XL","X","IX","V","IV","I"];
  let result = "";
  let remaining = number;
  romanValues.forEach((value, index) => {
    while (remaining >= value) { result += romanSymbols[index]; remaining -= value; }
  });
  return result;
}

// Plays once, `delayMs` after the card opens. Mounted from the start (not
// conditionally), same reasoning as DropReveal's DropSound: the file is loaded and
// ready before it plays, so there's no gap between the visual and the sound.
function PrestigeSound({ delayMs }) {
  const player = useAudioPlayer(PRESTIGE_SOUND);
  useEffect(() => {
    const timer = setTimeout(() => {
      player.seekTo(0).catch(() => {});
      player.play();
    }, delayMs);
    return () => clearTimeout(timer);
  }, []);
  return null;
}

// Two rings expanding out from the numeral and fading as they go, staggered so
// the second catches up to the first — nothing else in the app does this, which
// is the point: Prestige needs its own signature, not just "more of Mythic's".
function Shockwave({ color }) {
  const reduceMotion = useReducedMotion();
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(ring1, { toValue: 1, duration: 900, useNativeDriver: true }).start();
    Animated.timing(ring2, { toValue: 1, duration: 750, delay: 140, useNativeDriver: true }).start();
  }, []);

  if (reduceMotion) return null;

  const ringStyle = (anim, maxScale) => ({
    transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, maxScale] }) }],
    opacity:   anim.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
  });

  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: color }, ringStyle(ring1, 3.2)]} />
      <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: color }, ringStyle(ring2, 2.4)]} />
    </>
  );
}

// Flanks the numeral with two mirrored arcs of leaf shapes, open at the top.
// Each leaf's position and rotation comes from walking t from 0 to 1 along the
// left arc (angle and radius both interpolated, radius tapering inward so the
// branch narrows toward its tip) — the right side is the same leaves reflected
// across the vertical center, not a second hand-placed set.
function LaurelWreath({ color }) {
  const center = WREATH_SIZE / 2;

  const leaves = Array.from({ length: WREATH_LEAVES }, (_, leafIndex) => {
    const leafProgress = leafIndex / (WREATH_LEAVES - 1);
    const angleDeg   = WREATH_START_DEG + (WREATH_END_DEG - WREATH_START_DEG) * leafProgress;
    const angleRad   = (angleDeg * Math.PI) / 180;
    const radius     = WREATH_R_OUTER - (WREATH_R_OUTER - WREATH_R_INNER) * leafProgress;
    const cx         = center + radius * Math.cos(angleRad);
    const cy         = center - radius * Math.sin(angleRad);
    const leafLength = 15 - leafProgress * 7; // tapers toward the tip, like a real sprig
    const leafWidth  = 6 - leafProgress * 3;
    const rotation   = angleDeg + 90; // tangent to the arc at this point

    return { key: leafIndex, cx, cy, leafLength, leafWidth, rotation };
  });

  return (
    <Svg width={WREATH_SIZE} height={WREATH_SIZE} viewBox={`0 0 ${WREATH_SIZE} ${WREATH_SIZE}`} style={StyleSheet.absoluteFill}>
      {leaves.map(leaf => (
        <Ellipse
          key={`l-${leaf.key}`}
          cx={leaf.cx} cy={leaf.cy}
          rx={leaf.leafLength} ry={leaf.leafWidth}
          fill={color}
          opacity={0.85}
          transform={`rotate(${leaf.rotation} ${leaf.cx} ${leaf.cy})`}
        />
      ))}
      {leaves.map(leaf => {
        const mirroredCx = WREATH_SIZE - leaf.cx;
        return (
          <Ellipse
            key={`r-${leaf.key}`}
            cx={mirroredCx} cy={leaf.cy}
            rx={leaf.leafLength} ry={leaf.leafWidth}
            fill={color}
            opacity={0.85}
            transform={`rotate(${-leaf.rotation} ${mirroredCx} ${leaf.cy})`}
          />
        );
      })}
    </Svg>
  );
}

// A reward line fading in on its own delay, so the three rows land one after
// another instead of all at once — the same idea as the reward screen's ledger rows, just
// per-row instead of all-at-once, since there's room here for it to breathe.
function FadeRow({ delay, children }) {
  const reduceMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(opacity, { toValue: 1, duration: ROW_FADE_MS, delay, useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={[styles.rewardRow, { opacity }]}>{children}</Animated.View>;
}

// The credit reward counting up, the same move RewardCeremony's XpCount makes for a
// session's XP — Prestige's credit reward gets the same treatment, not a number
// that just appears, landing with the same light haptic punch.
function CreditCount({ target, color, delay }) {
  const reduceMotion = useReducedMotion();
  const counter = useRef(new Animated.Value(0)).current;
  const punch   = useRef(new Animated.Value(1)).current;
  const [shown, setShown] = useState(reduceMotion ? target : 0);

  useEffect(() => {
    if (reduceMotion || target <= 0) { setShown(target); return; }

    const listenerId = counter.addListener(({ value }) => setShown(Math.round(value)));
    Animated.timing(counter, {
      toValue:         target,
      duration:        CREDIT_COUNT_MS,
      delay,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (!finished) return;
      setShown(target);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      Animated.sequence([
        Animated.timing(punch, { toValue: 1.1, duration: 90,  useNativeDriver: true }),
        Animated.timing(punch, { toValue: 1,   duration: 150, useNativeDriver: true }),
      ]).start();
    });

    return () => { counter.removeListener(listenerId); counter.stopAnimation(); };
  }, []);

  return (
    <Animated.Text style={[styles.rewardValue, styles.creditsValue, { color, transform: [{ scale: punch }] }]}>
      {CREDITS_ICON} +{shown}
    </Animated.Text>
  );
}

// Everything below is keyed by skillName+prestigeLevel in the export at the
// bottom, so a second Prestige (even of the same skill, later, at a higher
// count) always gets a fresh instance — every Animated.Value here starts at
// its real initial value instead of wherever the last celebration left it.
function PrestigeCard({ skillName, prestigeLevel, creditReward, redzoneImmunity, onDismiss }) {
  const reduceMotion = useReducedMotion();
  const { accentColor } = useTheme() || {};
  const color    = SKILL_COLORS[skillName?.toUpperCase()] || accentColor || COLORS.accent;
  const shareRef = useRef(null);

  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardScale   = useRef(new Animated.Value(0.8)).current;
  const flash       = useRef(new Animated.Value(0)).current;
  const numeralPulse = useRef(new Animated.Value(0)).current;
  const numeralPop    = useRef(new Animated.Value(reduceMotion ? 1 : 0.6)).current;
  const [revealed, setRevealed] = useState(reduceMotion);

  const handleShare = () => shareViewAsImage(shareRef, "Share your Prestige");

  // The card arriving, and the charge building — the numeral itself breathes
  // (dim, pulsing) for CHARGE_MS before the reveal fires. Reduce Motion skips
  // straight to revealed, same rule DropReveal uses: the wait is the animation.
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (reduceMotion) {
      cardOpacity.setValue(1);
      cardScale.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.timing(cardOpacity, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.spring(cardScale,   { toValue: 1, tension: 55, friction: 8, useNativeDriver: true }),
    ]).start();

    const breathing = Animated.loop(Animated.sequence([
      Animated.timing(numeralPulse, { toValue: 1, duration: 380, useNativeDriver: true }),
      Animated.timing(numeralPulse, { toValue: 0, duration: 380, useNativeDriver: true }),
    ]));
    breathing.start();

    // Two quiet ticks during the charge, so it reads as building toward something
    // rather than just a slow fade-in.
    const tick1 = setTimeout(() => Haptics.selectionAsync(), Math.round(CHARGE_MS * 0.4));
    const tick2 = setTimeout(() => Haptics.selectionAsync(), Math.round(CHARGE_MS * 0.75));
    const revealTimer = setTimeout(() => { breathing.stop(); setRevealed(true); }, CHARGE_MS);

    return () => { clearTimeout(tick1); clearTimeout(tick2); clearTimeout(revealTimer); breathing.stop(); };
  }, []);

  // The reveal instant: a full-screen flash of the skill's color, three heavy
  // haptic pulses (one more than a Mythic drop's two), the numeral springing to
  // full size, and the sound.
  useEffect(() => {
    if (!revealed) return;

    if (!reduceMotion) {
      Animated.sequence([
        Animated.timing(flash, { toValue: 0.3, duration: 80,  useNativeDriver: true }),
        Animated.timing(flash, { toValue: 0,   duration: 520, useNativeDriver: true }),
      ]).start();
      Animated.spring(numeralPop, { toValue: 1, tension: 85, friction: 7, useNativeDriver: true }).start();
    }

    const pulseTimers = HAPTIC_PULSE_DELAYS_MS.map(delay =>
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), delay)
    );

    return () => pulseTimers.forEach(clearTimeout);
  }, [revealed]);

  const numeralScale   = numeralPulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.04] });
  const numeralOpacity = numeralPulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.85] });

  const rows = [
    redzoneImmunity && { key: "perk", label: "New Perk", value: "Red Zone Immunity" },
    // The one reward that's actually urgent — it's gone in 24h, unlike the other
    // two rows below, which are permanent from here on. Said once, here, instead
    // of lingering as a small badge on the Dashboard for the rest of the day.
    { key: "boost", label: "Double XP", value: "Next 24 hours" },
    { key: "xp", label: "XP Bonus", value: "+10% stacking" },
  ].filter(Boolean);
  const creditsDelay = rows.length * ROW_STAGGER_MS;

  return (
    <>
      {/* Full-screen tint at the reveal instant — behind everything, the one
          touch loot and level-ups don't have at all. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: flash }]} />

      <PrestigeSound delayMs={reduceMotion ? 0 : SOUND_STARTS_AFTER_MS} />

      <Animated.View style={[styles.card, { borderColor: color + "cc", opacity: cardOpacity, transform: [{ scale: cardScale }] }]}>
        <View style={[styles.glow, { backgroundColor: color + "14" }]} />

        <View ref={shareRef} collapsable={false} style={styles.shareableContent}>
          <Text style={styles.eyebrow}>PRESTIGE EVENT</Text>

          <View style={styles.stage}>
            <LaurelWreath color={color} />
            {revealed && !reduceMotion && (
              <>
                <Shockwave color={color} />
                <SparkBurst color={color} celebration={BURST} glyph={CREDITS_ICON} />
              </>
            )}
            <Animated.Text
              style={[
                styles.romanNumeral,
                { color },
                revealed
                  ? { transform: [{ scale: numeralPop }] }
                  : { opacity: numeralOpacity, transform: [{ scale: numeralScale }] },
              ]}
            >
              {toRoman(prestigeLevel || 1)}
            </Animated.Text>
          </View>

          <View style={styles.skillNameRow}>
            <SkillIcon skill={skillName} size={18} color={color} />
            <Text style={[styles.skillName, { color }]}>
              {skillName?.toUpperCase()}
            </Text>
          </View>

          {/* The one sentence on the card that actually talks to the player
              instead of labeling a stat — everything else here is a HUD
              readout (eyebrow, numeral, reward rows), which is right for a
              level-up that happens constantly but says nothing on its own
              for the rarest thing the app can show someone. Also does real
              work explaining what just happened: the skill really did reset. */}
          <Text style={styles.congrats}>Congratulations for Prestiging {skillName}!</Text>

          <View style={styles.divider} />

          {revealed && rows.map((row, index) => (
            <FadeRow key={row.key} delay={index * ROW_STAGGER_MS}>
              <Text style={styles.rewardLabel}>{row.label}</Text>
              <Text style={[styles.rewardValue, { color }]}>{row.value}</Text>
            </FadeRow>
          ))}
          {revealed && (
            <FadeRow delay={creditsDelay}>
              <Text style={styles.rewardLabel}>Credits</Text>
              <CreditCount target={creditReward ?? 0} color={color} delay={creditsDelay} />
            </FadeRow>
          )}

          <Text style={[styles.wordmark, { opacity: revealed ? 1 : 0 }]}>TAMIRO</Text>
        </View>

        <View style={[styles.actionRow, { opacity: revealed ? 1 : 0 }]}>
          <TouchableOpacity style={[styles.shareBtn, { borderColor: color }]} onPress={handleShare} disabled={!revealed}>
            <Text style={[styles.shareText, { color }]}>SHARE</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.dismissBtn, { borderColor: color }]} onPress={onDismiss} disabled={!revealed}>
            <Text style={[styles.dismissText, { color }]}>CONTINUE</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </>
  );
}

export default function PrestigeCinematic({ skillName, prestigeLevel, creditReward, redzoneImmunity, onDismiss }) {
  if (!skillName) return null;

  return (
    <Modal transparent animationType="none" visible={!!skillName}>
      <View style={styles.overlay}>
        <PrestigeCard
          key={`${skillName}-${prestigeLevel}`}
          skillName={skillName}
          prestigeLevel={prestigeLevel}
          creditReward={creditReward}
          redzoneImmunity={redzoneImmunity}
          onDismiss={onDismiss}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(9,12,19,0.92)",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    gap: 12,
    overflow: "hidden",
  },
  glow: { ...StyleSheet.absoluteFill, borderRadius: 16 },
  // Matches `card`'s own background, since a screenshot of just this view
  // otherwise loses it and comes out on a plain white canvas.
  shareableContent: {
    width: "100%",
    alignItems: "center",
    gap: 12,
    backgroundColor: COLORS.surface,
  },
  eyebrow: { color: COLORS.textMuted, fontSize: 11, letterSpacing: 3, fontFamily: FONTS.bold },

  stage: { width: STAGE_SIZE, height: STAGE_SIZE, alignItems: "center", justifyContent: "center" },
  ring: {
    position: "absolute",
    width: RING_SIZE,
    height: RING_SIZE,
    marginLeft: -RING_SIZE / 2,
    marginTop:  -RING_SIZE / 2,
    top:  "50%",
    left: "50%",
    borderRadius: RING_SIZE / 2,
    borderWidth: 2,
  },
  romanNumeral: { fontSize: 64, fontFamily: FONTS.bold, letterSpacing: 4 },

  skillNameRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  skillName: { fontSize: 16, fontFamily: FONTS.bold, letterSpacing: 3 },
  congrats: {
    fontFamily:    FONTS.regular,
    fontSize:      13,
    color:         COLORS.textMuted,
    textAlign:     "center",
    paddingHorizontal: 12,
  },
  divider: { width: "60%", height: 1, backgroundColor: COLORS.border, marginVertical: 4 },
  rewardRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    paddingHorizontal: 8,
  },
  rewardLabel: { color: COLORS.textMuted, fontSize: 13 },
  rewardValue: { fontSize: 13, fontFamily: FONTS.bold },
  creditsValue: { fontSize: 16 },
  wordmark: {
    color: "rgba(255,255,255,0.25)",
    fontSize: 10,
    fontFamily: FONTS.bold,
    letterSpacing: 4,
    marginTop: 4,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  shareBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  shareText: { fontSize: 12, fontFamily: FONTS.bold, letterSpacing: 2 },
  dismissBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 32,
    paddingVertical: 10,
  },
  dismissText: { fontSize: 12, fontFamily: FONTS.bold, letterSpacing: 2 },
});
