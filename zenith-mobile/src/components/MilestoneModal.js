import React, { useEffect, useMemo, useRef } from "react";
import { Modal, View, Text, Pressable, ScrollView, TouchableOpacity, Animated, Easing, StyleSheet, AccessibilityInfo } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useReducedMotionResolved } from "../hooks/useReducedMotion";
import { useShareWordmark } from "../hooks/useShareWordmark";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";
import { CREDITS_ICON } from "../constants/currency";
import { MILESTONE_DAYS, STREAK_SPARK_PATTERN } from "../constants/milestoneLook";
import { milestonePlanFor } from "../utils/milestonePlan";
import { tintOnto } from "../utils/tintOnto";
import { timeTo, chargeAnimation, discAnimation } from "../utils/rankArrivalMotion";
import { CelebrationCard, CelebrationButton } from "./CelebrationCard";
import LitDisc from "./LitDisc";
import NumberRoll from "./NumberRoll";
import ChargeRing from "./ChargeRing";
import RankSparks from "./RankSparks";
import RankPips from "./RankPips";
import WordRise from "./WordRise";
import { RankBackdrop, RankBloom, SparkleStars } from "./RankBackdrop";

const CHARGE_STARTS_AT_MS = 160;
const REDUCED_SNAP_MS     = 150;
const MAX_RING_DIAMETER   = 300;
const CHARGE_RING_SHARE   = 1.04;
const DISC_SHARE          = 0.76;
const CARD_RISE           = 16;
const ROW_RISE            = 6;
const SHIELD_RISE         = 24;
const FADE_MS             = 200;
const ROOM_FOR_RAYS       = 44;
const LIGHT_RIM_AMOUNT    = 0.45;
const LIGHTER_SPARK_AMOUNT = 0.35;
const ROW_HEIGHT          = 40;
const SHIELD_ROW_HEIGHT   = 56;
const SHIELD_SIZE         = 48;
const FLAME_POP           = 1.25;
const FLAME_GAP           = -6;
// The flame's size is the milestone's flame share of the footprint, scaled down to fit under the number.
const FLAME_UNDER_NUMBER  = 0.6;

const HAPTIC_IMPACT = { light: "Light", medium: "Medium", heavy: "Heavy" };
// A star that is simply there, for the card that has no twinkle.
const STILL = new Animated.Value(1);

function playTap(style) {
  if (style === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle[HAPTIC_IMPACT[style]]);
}

function Rise({ progress, distance = ROW_RISE, children }) {
  return (
    <Animated.View style={{
      width:     "100%",
      opacity:   progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
    }}>
      {children}
    </Animated.View>
  );
}

function ValueRow({ row }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel} maxFontSizeMultiplier={1.2}>{row.label}</Text>
      <Text style={styles.rowValue} maxFontSizeMultiplier={1.2}>{CREDITS_ICON} +{row.value}</Text>
    </View>
  );
}

// The shield arrives as its own small medallion, which rises and grows into place.
function ShieldRow({ row, progress }) {
  return (
    <Animated.View style={[styles.shieldRow, {
      opacity:   progress,
      transform: [
        { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [SHIELD_RISE, 0] }) },
        { scale:      progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
      ],
    }]}>
      <View style={styles.shieldMedallion}>
        <Ionicons name="shield-checkmark" size={26} color={COLORS.onAccent} />
      </View>
      <View style={styles.shieldText}>
        <Text style={styles.rowLabel} maxFontSizeMultiplier={1.2}>{row.label}</Text>
        <Text style={styles.shieldDetail} maxFontSizeMultiplier={1.2}>{row.detail}</Text>
      </View>
    </Animated.View>
  );
}

function MilestoneCard({ data, onDismiss, reduceMotion }) {
  const color = COLORS.streak;
  const plan  = useMemo(() => milestonePlanFor(data), [data]);
  const { look } = plan;
  const { wordmarkVisible, shareWithWordmark } = useShareWordmark();

  const snapAt     = plan.snapAtMs;
  const footprint  = look.footprint;
  // The number is a little smaller than on a rank card, to leave room for the flame under it.
  const numberSize = Math.round(footprint * (plan.days >= 100 ? 0.24 : 0.28));
  const flameSize  = Math.round(footprint * look.flameShare * FLAME_UNDER_NUMBER);
  const ringScaleLimit = MAX_RING_DIAMETER / (footprint * CHARGE_RING_SHARE);
  const discDiameter   = footprint * DISC_SHARE;
  const restValue  = reduceMotion ? 1 : 0;

  const shareRef = useRef(null);
  const overlay  = useRef(new Animated.Value(0)).current;
  const card     = useRef(new Animated.Value(0)).current;
  const charge   = useRef(new Animated.Value(0)).current;
  const disc     = useRef(new Animated.Value(1)).current;
  const sheen    = useRef(new Animated.Value(0)).current;
  const pop      = useRef(new Animated.Value(restValue)).current;
  const bloom    = useRef(new Animated.Value(look.bloom.rest)).current;
  const flame    = useRef(new Animated.Value(1)).current;
  const eyebrow  = useRef(new Animated.Value(restValue)).current;
  const sub      = useRef(new Animated.Value(restValue)).current;
  const button   = useRef(new Animated.Value(restValue)).current;
  const flights  = useRef(look.rings.map(() => new Animated.Value(restValue))).current;
  const rowValues = useRef(plan.rows.map(() => new Animated.Value(restValue))).current;

  const motionPlan = useMemo(() => ({ chargeMs: look.chargeMs, pop: look.pop, dip: look.dip, kind: "newRank", arrival: null }), [look]);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(plan.announcement);

    const timers = [];
    const snap = reduceMotion ? REDUCED_SNAP_MS : snapAt;
    look.haptics.forEach(tap => timers.push(setTimeout(() => playTap(tap.style), Math.max(0, snap + tap.at))));

    if (reduceMotion) {
      const fade = Animated.parallel([timeTo(overlay, 1, { duration: REDUCED_SNAP_MS }), timeTo(card, 1, { duration: REDUCED_SNAP_MS })]);
      fade.start();
      return () => { fade.stop(); timers.forEach(clearTimeout); };
    }

    const animations = Animated.parallel([
      timeTo(overlay, 1, { duration: FADE_MS }),
      timeTo(card,    1, { duration: 260 }),
      chargeAnimation(charge, motionPlan),
      discAnimation(disc, motionPlan),
      ...flights.map((flight, index) => timeTo(flight, 1, { delay: snapAt + look.rings[index].at, duration: 560 })),
      Animated.sequence([
        Animated.delay(snapAt),
        timeTo(bloom, look.bloom.peak, { duration: 120 }),
        timeTo(bloom, look.bloom.rest, { duration: 700 }),
      ]),
      Animated.sequence([
        Animated.delay(snapAt),
        timeTo(flame, FLAME_POP, { duration: 110 }),
        timeTo(flame, 1, { duration: 220 }),
      ]),
      timeTo(sheen,   1, { delay: snapAt + 140, duration: 500, easing: Easing.linear }),
      timeTo(eyebrow, 1, { delay: snapAt + 80,  duration: FADE_MS }),
      timeTo(sub,     1, { delay: snapAt + look.at.sub,    duration: FADE_MS }),
      timeTo(button,  1, { delay: snapAt + look.at.button, duration: FADE_MS }),
      ...(plan.isShieldBack ? [] : [timeTo(pop, 1, { delay: snapAt + 240, duration: 330, easing: Easing.linear })]),
      ...rowValues.map((value, index) => timeTo(value, 1, { delay: snapAt + plan.rows[index].at, duration: plan.rows[index].key === "shield" ? 240 : FADE_MS })),
    ]);
    animations.start();

    return () => { animations.stop(); timers.forEach(clearTimeout); };
  }, []);

  const rimColor     = look.rim === "light" ? tintOnto(color, COLORS.white, LIGHT_RIM_AMOUNT) : COLORS.white;
  const decoration   = { ...look.decoration, rankGeometry: true };
  const sheenShift   = sheen.interpolate({ inputRange: [0, 1], outputRange: [-discDiameter, discDiameter] });
  const [chargeFlight, ...extraFlights] = flights;
  const chargeSize   = footprint * 1.12;
  const ringSize     = footprint * CHARGE_RING_SHARE;
  const sparkAccent  = look.goldSparks ? COLORS.gold : tintOnto(color, COLORS.white, LIGHTER_SPARK_AMOUNT);
  const sparkWaves   = look.sparks.map(wave => ({ ...wave, pattern: STREAK_SPARK_PATTERN }));
  const starReveals  = look.sparkles ? Array.from({ length: look.sparkles.count }).map(() => STILL) : null;

  return (
    <Modal transparent animationType="none" visible onRequestClose={onDismiss}>
      <Pressable style={styles.root} accessible={false} onPress={onDismiss} onAccessibilityEscape={onDismiss} testID="milestone-scrim">
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlay, opacity: overlay }]} />

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Animated.View
          accessibilityViewIsModal
          style={{
            width:      "100%",
            alignItems: "center",
            gap:        12,
            opacity:    card,
            transform:  [{ translateY: card.interpolate({ inputRange: [0, 1], outputRange: [CARD_RISE, 0] }) }],
          }}
        >
          <View ref={shareRef} collapsable={false} style={styles.shareArea}>
            <CelebrationCard
              color={color} maxWidth={340} tint={look.tint} frame={look.frame}
              topPadding={look.rays || look.sparkles ? ROOM_FOR_RAYS : undefined}
            >
              <View style={{ width: footprint, height: footprint }}>
                <RankBackdrop look={look} footprint={footprint} />
                {starReveals && <SparkleStars sparkles={look.sparkles} footprint={footprint} reveals={starReveals} />}
                <RankBloom footprint={footprint} ratio={look.bloom.size} color={color} opacity={bloom} />

                <Animated.View style={{ width: footprint, height: footprint, transform: [{ scale: disc }] }}>
                  <LitDisc size={footprint} color={color} decoration={decoration} rimColor={rimColor} sheenStripe={look.sheenStripe}>
                    <View style={styles.discContent}>
                      <NumberRoll from={plan.days - 1} to={plan.days} fontSize={numberSize} color={COLORS.onAccent} startAfterMs={snapAt} instant={reduceMotion} />
                      <Animated.View
                        style={{ marginTop: FLAME_GAP, transform: [{ scale: flame }] }}
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                      >
                        <Ionicons name="flame" size={flameSize} color={COLORS.onAccent} />
                      </Animated.View>
                    </View>
                  </LitDisc>

                  {!reduceMotion && (
                    <View style={[styles.sheenClip, { top: (footprint - discDiameter) / 2, left: (footprint - discDiameter) / 2, width: discDiameter, height: discDiameter, borderRadius: discDiameter / 2 }]} pointerEvents="none">
                      <Animated.View style={{ width: "40%", height: "140%", transform: [{ translateX: sheenShift }, { rotate: "20deg" }] }}>
                        <View style={styles.sheenBand} />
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
                        transform: [{ scale: chargeFlight.interpolate({ inputRange: [0, 1], outputRange: [1, Math.min(look.rings[0].scale, ringScaleLimit)] }) }],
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
                          transform: [{ scale: flight.interpolate({ inputRange: [0, 1], outputRange: [1, Math.min(look.rings[index + 1].scale, ringScaleLimit)] }) }],
                        }}
                      />
                    ))}

                    <RankSparks waves={sparkWaves} color={color} goldColor={sparkAccent} startAfterMs={snapAt} />
                  </>
                )}
              </View>

              <RankPips ordinal={look.ordinal} total={MILESTONE_DAYS.length} color={color} goldRing={plan.days >= 100} pop={!plan.isShieldBack && !reduceMotion ? pop : null} />

              <View style={styles.titleBlock}>
                {plan.eyebrow && <Animated.Text style={[styles.eyebrow, { opacity: eyebrow }]} maxFontSizeMultiplier={1.2}>{plan.eyebrow}</Animated.Text>}
                <WordRise text={plan.title} fontSize={28} startAfterMs={snapAt + 120} instant={reduceMotion} />
                {look.underline && <View style={styles.underline} />}
              </View>

              <Rise progress={sub}>
                <Text style={styles.sub} maxFontSizeMultiplier={1.2}>{plan.sub}</Text>
              </Rise>

              {plan.rows.length > 0 && (
                <View style={styles.rows}>
                  {plan.rows.map((row, index) => (
                    row.key === "shield"
                      ? <ShieldRow key={row.key} row={row} progress={rowValues[index]} />
                      : <Rise key={row.key} progress={rowValues[index]}><ValueRow row={row} /></Rise>
                  ))}
                </View>
              )}

              <Text style={[styles.wordmark, { opacity: wordmarkVisible ? 1 : 0 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">Tamiro</Text>
              <Animated.View style={{ width: "100%", opacity: button, gap: 8 }}>
                <View style={{ width: "100%", gap: 8, opacity: wordmarkVisible ? 0 : 1 }}>
                  <CelebrationButton label="Keep going" color={color} onPress={onDismiss} />
                  <TouchableOpacity
                    style={styles.shareButton}
                    onPress={() => shareWithWordmark(shareRef, "Share your streak")}
                    accessibilityRole="button"
                    accessibilityLabel="Share this milestone"
                  >
                    <Text style={styles.shareText} maxFontSizeMultiplier={1.2}>Share</Text>
                  </TouchableOpacity>
                </View>
              </Animated.View>
            </CelebrationCard>
          </View>

        </Animated.View>
        </ScrollView>
      </Pressable>
    </Modal>
  );
}

/**
 * A streak milestone: the days in a lit disc, the credits and drop it paid, and the
 * shield when it unlocks one. It uses the rank-up's sequence and waits for a tap.
 *
 * @param {{ data: { days: number, credits_earned: number, loot: { rarity: string, credits_earned: number } | null, shield_unlocked: boolean }, onDismiss: () => void }} props
 */
export default function MilestoneModal({ data, onDismiss }) {
  const reduceMotion = useReducedMotionResolved();
  if (reduceMotion === null) return null;
  return <MilestoneCard data={data} onDismiss={onDismiss} reduceMotion={reduceMotion} />;
}

const styles = StyleSheet.create({
  root: {
    flex:              1,
    paddingHorizontal: 24,
  },
  scroll: { width: "100%" },
  discContent: { alignItems: "center", justifyContent: "center" },
  shareArea: { width: "100%", maxWidth: 340, alignItems: "center" },
  scrollContent: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 24 },
  sheenClip: {
    position:       "absolute",
    overflow:       "hidden",
    alignItems:     "center",
    justifyContent: "center",
  },
  sheenBand: { flex: 1, backgroundColor: "rgba(255,255,255,0.22)" },
  titleBlock: { alignItems: "center", gap: 4 },
  eyebrow: {
    color:      "rgba(255,255,255,0.8)",
    fontSize:   13,
    fontFamily: FONTS.mono,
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
  rows: { width: "100%", marginTop: 4 },
  row: {
    height:         ROW_HEIGHT,
    flexDirection:  "row",
    alignItems:     "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  rowLabel: {
    color:      "rgba(255,255,255,0.8)",
    fontSize:   13,
    fontFamily: FONTS.mono,
  },
  rowValue: {
    color:      COLORS.gold,
    fontSize:   15,
    fontFamily: FONTS.monoBold,
  },
  shieldRow: {
    height:         SHIELD_ROW_HEIGHT,
    flexDirection:  "row",
    alignItems:     "center",
    gap:            12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  shieldMedallion: {
    width:           SHIELD_SIZE,
    height:          SHIELD_SIZE,
    borderRadius:    SHIELD_SIZE / 2,
    borderWidth:     2,
    borderColor:     "rgba(255,255,255,0.9)",
    backgroundColor: COLORS.shield,
    alignItems:      "center",
    justifyContent:  "center",
  },
  shieldText:   { flex: 1, gap: 2 },
  shieldDetail: {
    color:      COLORS.white,
    fontSize:   13,
    fontFamily: FONTS.semiBold,
  },
  wordmark: {
    color:      "rgba(255,255,255,0.6)",
    fontSize:   12,
    fontFamily: FONTS.mono,
    marginTop:  4,
  },
  shareButton: {
    height:          44,
    borderRadius:    12,
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.5)",
    alignItems:      "center",
    justifyContent:  "center",
  },
  shareText: {
    color:      "rgba(255,255,255,0.9)",
    fontSize:   14,
    fontFamily: FONTS.semiBold,
  },
});
