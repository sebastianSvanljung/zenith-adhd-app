import React, { useEffect, useMemo, useRef } from "react";
import { Modal, View, Text, Pressable, Animated, Easing, StyleSheet, AccessibilityInfo } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotionResolved } from "../hooks/useReducedMotion";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";
import { rankUpPlanFor } from "../utils/rankUpPlan";
import { tintOnto } from "../utils/tintOnto";
import { timeTo, chargeAnimation, discAnimation, arrivalAnimations } from "../utils/rankArrivalMotion";
import { CelebrationCard, CelebrationButton } from "./CelebrationCard";
import LitDisc from "./LitDisc";
import NumberRoll from "./NumberRoll";
import ChargeRing from "./ChargeRing";
import RankSparks from "./RankSparks";
import RankPips from "./RankPips";
import LetterRise from "./LetterRise";
import RankArrival, { windowOf } from "./RankArrival";
import { RankBackdrop, RankBloom, SparkleStars } from "./RankBackdrop";

const DISC_SHARE            = 0.76;
const REDUCED_SNAP_MS       = 150;
const MAX_RING_DIAMETER     = 300;
const CHARGE_RING_SHARE     = 1.04;
const CARD_RISE             = 16;
const TEXT_RISE             = 6;
const TEXT_MS               = 200;
const LIGHT_RIM_AMOUNT      = 0.45;
// Rays and stars reach past the disc, so a card that has them needs more room above it.
const ROOM_FOR_RAYS         = 44;

const HAPTIC_IMPACT = { light: "Light", medium: "Medium", heavy: "Heavy" };

// A star or mark that is simply there, for a card with nothing arriving.
const STILL = new Animated.Value(1);

function playTap(style) {
  if (style === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle[HAPTIC_IMPACT[style]]);
}

function Rise({ progress, children }) {
  return (
    <Animated.View style={{
      opacity:   progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [TEXT_RISE, 0] }) }],
    }}>
      {children}
    </Animated.View>
  );
}

function RankUpCard({ data, onDismiss, reduceMotion }) {
  const { accentColor } = useTheme() || {};
  const color = accentColor || COLORS.accent;
  const plan  = useMemo(() => rankUpPlanFor(data.level, data.previousLevel ?? data.level - 1), [data.level, data.previousLevel]);
  const { copy, look } = plan;

  const isRank    = plan.kind !== "step";
  const snapAt    = plan.snapAtMs;
  const footprint = look.footprint;
  const numberSize = Math.round(footprint * (data.level >= 100 ? 0.28 : 0.33));
  const previousLevel = data.previousLevel ?? data.level - 1;
  const ringScaleLimit = MAX_RING_DIAMETER / (footprint * CHARGE_RING_SHARE);

  const restValue = reduceMotion ? 1 : 0;
  const overlay    = useRef(new Animated.Value(0)).current;
  const card       = useRef(new Animated.Value(0)).current;
  const charge     = useRef(new Animated.Value(0)).current;
  const disc       = useRef(new Animated.Value(1)).current;
  const sheen      = useRef(new Animated.Value(0)).current;
  const pop        = useRef(new Animated.Value(restValue)).current;
  const bloom      = useRef(new Animated.Value(look.bloom)).current;
  const eyebrow    = useRef(new Animated.Value(restValue)).current;
  const title      = useRef(new Animated.Value(restValue)).current;
  const sub        = useRef(new Animated.Value(restValue)).current;
  const button     = useRef(new Animated.Value(restValue)).current;
  const flights    = useRef(plan.rings.map(() => new Animated.Value(restValue))).current;
  const arrivalProgress = useRef(new Animated.Value(0)).current;
  const arrivalSteady   = useRef(new Animated.Value(0)).current;
  const sink       = useRef(new Animated.Value(0)).current;
  const shake      = useRef(new Animated.Value(0)).current;
  const arrival    = reduceMotion ? null : plan.arrival;

  useEffect(() => {
    // The sub line often names the level already, so the level is only said when nothing else does.
    const opening = copy.eyebrow ?? (copy.sub.startsWith("Level") ? null : `Level ${data.level}`);
    AccessibilityInfo.announceForAccessibility([opening, copy.title, copy.sub].filter(Boolean).join(". ") + ".");

    const timers = [];
    const snap = reduceMotion ? REDUCED_SNAP_MS : snapAt;
    plan.haptics.forEach(tap => timers.push(setTimeout(() => playTap(tap.style), Math.max(0, snap + tap.at))));

    if (reduceMotion) {
      const fade = Animated.parallel([timeTo(overlay, 1, { duration: REDUCED_SNAP_MS }), timeTo(card, 1, { duration: REDUCED_SNAP_MS })]);
      fade.start();
      return () => { fade.stop(); timers.forEach(clearTimeout); };
    }

    const textAt = isRank ? { title: snapAt + 120, sub: snapAt + 520, button: snapAt + 600 }
                          : { title: snapAt + 80,  sub: snapAt + 160, button: snapAt + 240 };

    const animations = Animated.parallel([
      timeTo(overlay, 1, { duration: 200 }),
      timeTo(card,    1, { duration: 260 }),
      chargeAnimation(charge, plan),
      discAnimation(disc, plan),
      ...flights.map((flight, index) => timeTo(flight, 1, { delay: snapAt + plan.rings[index].at, duration: plan.rings[index].durationMs })),
      Animated.sequence([
        Animated.delay(snapAt),
        timeTo(bloom, plan.bloom.peak, { duration: 120 }),
        timeTo(bloom, look.bloom, { duration: 700 }),
      ]),
      timeTo(sheen, 1, { delay: snapAt + (isRank ? 240 : 140), duration: 500, easing: Easing.linear }),
      timeTo(eyebrow, 1, { delay: textAt.title, duration: TEXT_MS }),
      timeTo(title,   1, { delay: textAt.title, duration: TEXT_MS }),
      timeTo(sub,     1, { delay: textAt.sub,   duration: TEXT_MS }),
      timeTo(button,  1, { delay: textAt.button, duration: TEXT_MS }),
      ...(isRank ? [timeTo(pop, 1, { delay: snapAt + 260, duration: 330, easing: Easing.linear })] : []),
      ...arrivalAnimations(plan, { progress: arrivalProgress, steady: arrivalSteady, sink, shake }),
    ]);
    animations.start();

    return () => { animations.stop(); timers.forEach(clearTimeout); };
  }, []);

  const lightRim   = tintOnto(color, COLORS.white, LIGHT_RIM_AMOUNT);
  // The piece that is arriving is left out of the still disc and drawn by RankArrival.
  const hides      = arrival?.hides ?? {};
  const rimColor   = look.rim === "light" && !hides.rim ? lightRim : COLORS.white;
  const decoration = {
    innerRing: look.innerRing && !hides.innerRing, ticks: look.ticks, ticksShown: hides.ticks ?? "all",
    halo: hides.halo ? null : look.halo, rankGeometry: true,
    outerRim: hides.outerRim === "gold" ? "white" : hides.outerRim ? null : look.outerRim,
    longTickEvery: hides.longTicks ? 0 : look.longTickEvery,
    secondHalo: hides.secondHalo ? null : look.secondHalo,
  };

  // Pieces that come in on a cue read the arrival value through a window of it.
  const sparkleReveals = useMemo(() => {
    if (!look.sparkles) return null;
    const timing = arrival?.sparkles;
    return Array.from({ length: look.sparkles.count }).map((_, index) => {
      if (!timing) return STILL;
      const from = timing.fromMs + index * timing.staggerMs;
      return windowOf(arrivalProgress, from / arrival.durationMs, (from + timing.twinkleMs) / arrival.durationMs);
    });
  }, [arrival, look.sparkles]);
  const underlineGrow    = arrival?.underline ? windowOf(arrivalProgress, arrival.underline[0], arrival.underline[1]) : STILL;
  const topWashReveal    = arrival?.topWash ? windowOf(arrivalProgress, arrival.topWash[0], arrival.topWash[1]) : null;
  const cornerReveals    = arrival?.corners ? arrival.corners.map(([from, to]) => windowOf(arrivalProgress, from, to)) : null;
  const innerLineReveal  = hides.innerLine ? arrivalProgress : null;

  const discDiameter = footprint * DISC_SHARE;
  const sheenShift   = sheen.interpolate({ inputRange: [0, 1], outputRange: [-discDiameter, discDiameter] });
  const [chargeFlight, ...extraFlights] = flights;
  const chargeSize   = footprint * 1.12;
  const ringSize     = footprint * CHARGE_RING_SHARE;

  return (
    <Modal transparent animationType="none" visible onRequestClose={onDismiss}>
      <Pressable style={styles.root} accessible={false} onPress={onDismiss} onAccessibilityEscape={onDismiss} testID="rankup-scrim">
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlay, opacity: overlay }]} />
        {arrival?.deepenOverlay && (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlayDeepening, opacity: arrivalProgress }]} />
        )}

        <Animated.View
          accessibilityViewIsModal
          style={{
            width:      "100%",
            alignItems: "center",
            opacity:    card,
            transform:  [{ translateY: card.interpolate({ inputRange: [0, 1], outputRange: [CARD_RISE, 0] }) }],
          }}
        >
          <CelebrationCard
            color={color} maxWidth={320} tint={look.cardTint} frame={look.frame} topWash={look.topWash}
            topPadding={look.rays || look.sparkles ? ROOM_FOR_RAYS : undefined}
            topWashReveal={topWashReveal} innerLineReveal={innerLineReveal} cornerReveals={cornerReveals}
          >
            <View style={{ width: footprint, height: footprint }}>
              <RankBackdrop look={look} footprint={footprint} hide={hides.rays ?? null} />
              {sparkleReveals && <SparkleStars sparkles={look.sparkles} footprint={footprint} reveals={sparkleReveals} />}
              <RankBloom footprint={footprint} ratio={plan.bloom.size} color={color} opacity={bloom} />

              <Animated.View style={{ width: footprint, height: footprint, transform: [{ translateX: shake }, { translateY: sink }, { scale: disc }] }}>
                <LitDisc size={footprint} color={color} decoration={decoration} rimColor={rimColor} sheenStripe={look.sheenStripe && !hides.sheenStripe}>
                  <NumberRoll from={previousLevel} to={data.level} fontSize={numberSize} color={COLORS.onAccent} startAfterMs={snapAt} instant={reduceMotion} />
                </LitDisc>

                {arrival && (
                  <RankArrival
                    kind={arrival.kind} look={look} footprint={footprint} color={color} rimColor={lightRim}
                    progress={arrivalProgress} steadyProgress={arrivalSteady}
                  />
                )}

                {!reduceMotion && (
                  <View style={[styles.sheenClip, { top: (footprint - discDiameter) / 2, left: (footprint - discDiameter) / 2, width: discDiameter, height: discDiameter, borderRadius: discDiameter / 2 }]} pointerEvents="none">
                    <Animated.View style={{ width: "40%", height: "140%", transform: [{ translateX: sheenShift }, { rotate: "20deg" }] }}>
                      <LinearGradient
                        colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.35)", "rgba(255,255,255,0)"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={StyleSheet.absoluteFill}
                      />
                    </Animated.View>
                  </View>
                )}
              </Animated.View>

              {!reduceMotion && (
                <>
                  <Animated.View
                    pointerEvents="none"
                    style={{
                      position: "absolute", left: (footprint - chargeSize) / 2, top: (footprint - chargeSize) / 2,
                      opacity:   chargeFlight.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                      transform: [{ scale: chargeFlight.interpolate({ inputRange: [0, 1], outputRange: [1, Math.min(plan.rings[0].scale, ringScaleLimit)] }) }],
                    }}
                  >
                    <ChargeRing footprint={footprint} color={color} charge={charge} />
                  </Animated.View>

                  {extraFlights.map((flight, index) => (
                    <Animated.View
                      key={index}
                      pointerEvents="none"
                      style={{
                        position: "absolute", left: (footprint - ringSize) / 2, top: (footprint - ringSize) / 2,
                        width: ringSize, height: ringSize, borderRadius: ringSize / 2, borderWidth: 2, borderColor: color,
                        opacity:   flight.interpolate({ inputRange: [0, 0.001, 1], outputRange: [0, 0.6, 0] }),
                        transform: [{ scale: flight.interpolate({ inputRange: [0, 1], outputRange: [1, Math.min(plan.rings[index + 1].scale, ringScaleLimit)] }) }],
                      }}
                    />
                  ))}

                  <RankSparks waves={plan.sparks} color={color} goldColor={plan.goldSparks ? COLORS.gold : null} startAfterMs={snapAt} />
                </>
              )}
            </View>

            <RankPips ordinal={look.ordinal} color={color} goldRing={look.pipRing === "gold"} pop={isRank && !reduceMotion ? pop : null} />

            <View style={styles.titleBlock}>
              {copy.eyebrow && (
                <Animated.Text style={[styles.eyebrow, { opacity: eyebrow }]} maxFontSizeMultiplier={1.2}>{copy.eyebrow}</Animated.Text>
              )}
              {isRank ? (
                <LetterRise
                  text={copy.title} fontSize={look.titleSize} startAfterMs={snapAt + 120} instant={reduceMotion}
                  riseDistance={arrival?.letterRise} converge={arrival?.converge} staggerMs={arrival?.letterStaggerMs}
                />
              ) : (
                <Rise progress={title}>
                  <Text style={[styles.title, { fontSize: look.titleSize }]} accessibilityRole="header" maxFontSizeMultiplier={1.2}>{copy.title}</Text>
                </Rise>
              )}
              {look.underline && <Animated.View style={[styles.underline, { transform: [{ scaleX: underlineGrow }] }]} />}
            </View>

            <Rise progress={sub}>
              <Text style={styles.sub} maxFontSizeMultiplier={1.2}>{copy.sub}</Text>
            </Rise>

            <Animated.View style={{ width: "100%", opacity: button }}>
              <CelebrationButton label={copy.button} color={color} onPress={onDismiss} />
            </Animated.View>
          </CelebrationCard>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

/**
 * The overall level-up, played from the level the session started at to the level
 * it ended on. It waits until the Reduce Motion setting is known, so nobody sees
 * motion they asked not to, and it waits for a tap to close.
 *
 * @param {{ data: { level: number, previousLevel?: number }, onDismiss: () => void }} props
 */
export default function RankUpModal({ data, onDismiss }) {
  const reduceMotion = useReducedMotionResolved();
  if (reduceMotion === null) return null;
  return <RankUpCard data={data} onDismiss={onDismiss} reduceMotion={reduceMotion} />;
}

const styles = StyleSheet.create({
  root: {
    flex:              1,
    alignItems:        "center",
    justifyContent:    "center",
    paddingHorizontal: 24,
  },
  sheenClip: {
    position:       "absolute",
    overflow:       "hidden",
    alignItems:     "center",
    justifyContent: "center",
  },
  titleBlock: { alignItems: "center", gap: 4 },
  eyebrow: {
    color:      "rgba(255,255,255,0.8)",
    fontSize:   13,
    fontFamily: FONTS.mono,
  },
  title: {
    color:      COLORS.white,
    fontFamily: FONTS.black,
    textAlign:  "center",
  },
  underline: {
    width:           40,
    height:          2,
    marginTop:       6,
    backgroundColor: COLORS.gold,
  },
  sub: {
    color:      "rgba(255,255,255,0.8)",
    fontSize:   13,
    fontFamily: FONTS.mono,
    textAlign:  "center",
  },
});
