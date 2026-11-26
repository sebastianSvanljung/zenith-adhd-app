import React, { useEffect, useMemo, useRef } from "react";
import { Modal, View, Text, Pressable, ScrollView, TouchableOpacity, Animated, Easing, StyleSheet, AccessibilityInfo } from "react-native";
import * as Haptics from "expo-haptics";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotionResolved } from "../hooks/useReducedMotion";
import { useShareWordmark } from "../hooks/useShareWordmark";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";
import { SKILL_MASTERED_LOOK as LOOK } from "../constants/skillMasteredLook";
import { skill99PlanFor } from "../utils/skill99Plan";
import { prestigeButtonColor } from "../utils/skillCardLook";
import { tintOnto } from "../utils/tintOnto";
import { timeTo, chargeAnimation, discAnimation, CHARGE_STARTS_AT_MS } from "../utils/rankArrivalMotion";
import { CelebrationCard, CelebrationButton } from "./CelebrationCard";
import LitDisc from "./LitDisc";
import NumberRoll from "./NumberRoll";
import ChargeRing from "./ChargeRing";
import RankSparks from "./RankSparks";
import LetterRise from "./LetterRise";
import SkillIcon from "./SkillIcon";
import { RankBackdrop, RankBloom } from "./RankBackdrop";

const SNAP_AT_MS           = CHARGE_STARTS_AT_MS + LOOK.chargeMs;
const REDUCED_SNAP_MS      = 150;
const FADE_MS              = 200;
const CARD_RISE            = 16;
const ROW_RISE             = 6;
const ROOM_FOR_RAYS        = 44;
const MAX_RING_DIAMETER    = 300;
const CHARGE_RING_SHARE    = 1.04;
const CHARGE_SVG_SHARE     = 1.12;
const DISC_SHARE           = 0.76;
const GLYPH_SIZE           = 56;
const GLYPH_POP            = 1.18;
const PILL_WIDTH           = 80;
const PILL_HEIGHT          = 28;
const PILL_TOP             = 116;
const PILL_NUMBER_SIZE     = 18;
const LIGHT_RIM_AMOUNT     = 0.45;
const LIGHTER_SPARK_AMOUNT = 0.35;
const NO_BREAK_SPACE       = "\u00a0";

const HAPTIC_IMPACT = { light: "Light", medium: "Medium", heavy: "Heavy" };

function playTap(style) {
  if (style === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle[HAPTIC_IMPACT[style]]);
}

function Rise({ progress, children }) {
  return (
    <Animated.View style={{
      width:     "100%",
      opacity:   progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [ROW_RISE, 0] }) }],
    }}>
      {children}
    </Animated.View>
  );
}

function GhostButton({ label, accessibilityLabel = label, onPress }) {
  return (
    <TouchableOpacity style={styles.ghost} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <Text style={styles.ghostText} maxFontSizeMultiplier={1.2}>{label}</Text>
    </TouchableOpacity>
  );
}

function SkillMasteredCard({ data, onDismiss, onPrestigeNow, reduceMotion }) {
  const { accentColor } = useTheme() || {};
  const themeAccent = accentColor || COLORS.accent;
  const color       = SKILL_COLORS[data.skillName?.toUpperCase()] ?? themeAccent;
  const buttonColor = prestigeButtonColor(color, themeAccent);

  const plan = useMemo(
    () => skill99PlanFor({ skillName: data.skillName, prestigeLevelBefore: data.prestigeLevelBefore ?? null, rankLevel: data.rankLevel }),
    [data.skillName, data.prestigeLevelBefore, data.rankLevel],
  );

  const { wordmarkVisible: capturing, shareWithWordmark } = useShareWordmark();
  const restValue = reduceMotion ? 1 : 0;

  const shareRef  = useRef(null);
  const overlay   = useRef(new Animated.Value(0)).current;
  const card      = useRef(new Animated.Value(0)).current;
  const charge    = useRef(new Animated.Value(0)).current;
  const disc      = useRef(new Animated.Value(1)).current;
  const glyph     = useRef(new Animated.Value(1)).current;
  const sheen     = useRef(new Animated.Value(0)).current;
  const bloom     = useRef(new Animated.Value(LOOK.bloom.rest)).current;
  const eyebrow   = useRef(new Animated.Value(restValue)).current;
  const sub       = useRef(new Animated.Value(restValue)).current;
  const perks     = useRef(new Animated.Value(restValue)).current;
  const rank      = useRef(new Animated.Value(restValue)).current;
  const primary   = useRef(new Animated.Value(restValue)).current;
  const secondary = useRef(new Animated.Value(restValue)).current;
  const flights   = useRef(LOOK.rings.map(() => new Animated.Value(restValue))).current;

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(plan.announcement);

    const snap   = reduceMotion ? REDUCED_SNAP_MS : SNAP_AT_MS;
    const timers = LOOK.haptics.map(tap => setTimeout(() => playTap(tap.style), snap + tap.at));

    if (reduceMotion) {
      const fade = Animated.parallel([timeTo(overlay, 1, { duration: REDUCED_SNAP_MS }), timeTo(card, 1, { duration: REDUCED_SNAP_MS })]);
      fade.start();
      return () => { fade.stop(); timers.forEach(clearTimeout); };
    }

    const motionPlan = { chargeMs: LOOK.chargeMs, pop: LOOK.pop, dip: LOOK.dip, kind: "newRank", arrival: null };
    const arriveAt = (value, afterSnap) => timeTo(value, 1, { delay: SNAP_AT_MS + afterSnap, duration: FADE_MS });

    const animations = Animated.parallel([
      timeTo(overlay, 1, { duration: FADE_MS }),
      timeTo(card,    1, { duration: 260 }),
      chargeAnimation(charge, motionPlan),
      discAnimation(disc, motionPlan),
      ...flights.map((flight, index) => timeTo(flight, 1, { delay: SNAP_AT_MS + LOOK.rings[index].at, duration: 560 })),
      Animated.sequence([
        Animated.delay(SNAP_AT_MS),
        timeTo(bloom, LOOK.bloom.peak, { duration: 120 }),
        timeTo(bloom, LOOK.bloom.rest, { duration: 700 }),
      ]),
      Animated.sequence([
        Animated.delay(SNAP_AT_MS),
        timeTo(glyph, GLYPH_POP, { duration: 110 }),
        timeTo(glyph, 1, { duration: 220 }),
      ]),
      timeTo(sheen, 1, { delay: SNAP_AT_MS + LOOK.at.sheen, duration: 500, easing: Easing.linear }),
      arriveAt(eyebrow,   LOOK.at.eyebrow),
      arriveAt(sub,       LOOK.at.sub),
      arriveAt(perks,     LOOK.at.perks),
      arriveAt(rank,      LOOK.at.rank),
      arriveAt(primary,   LOOK.at.primary),
      arriveAt(secondary, LOOK.at.secondary),
    ]);
    animations.start();

    return () => { animations.stop(); timers.forEach(clearTimeout); };
  }, []);

  const { footprint } = LOOK;
  const discDiameter   = footprint * DISC_SHARE;
  const discInset      = (footprint - discDiameter) / 2;
  const chargeSize     = footprint * CHARGE_SVG_SHARE;
  const ringSize       = footprint * CHARGE_RING_SHARE;
  const ringScaleLimit = MAX_RING_DIAMETER / ringSize;
  const [chargeFlight, ...extraFlights] = flights;
  const sheenShift     = sheen.interpolate({ inputRange: [0, 1], outputRange: [-discDiameter, discDiameter] });

  // While the picture is taken only the achievement stays: no offer and no buttons.
  const hiddenWhileCapturing = { width: "100%", opacity: capturing ? 0 : 1 };
  const prestigeNow = () => onPrestigeNow(data.skillName);
  const share       = () => { shareWithWordmark(shareRef, "Share your achievement"); };

  return (
    <Modal transparent animationType="none" visible onRequestClose={onDismiss}>
      <Pressable style={styles.root} accessible={false} onPress={onDismiss} onAccessibilityEscape={onDismiss} testID="skill99-scrim">
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlay, opacity: overlay }]} />

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <Animated.View
            accessibilityViewIsModal
            // A tap on the card itself must not reach the scrim and throw the offer away.
            onStartShouldSetResponder={() => true}
            style={[styles.shareArea, {
              opacity:   card,
              transform: [{ translateY: card.interpolate({ inputRange: [0, 1], outputRange: [CARD_RISE, 0] }) }],
            }]}
          >
            <View ref={shareRef} collapsable={false} style={styles.shareArea}>
              <CelebrationCard color={color} maxWidth={340} tint={LOOK.tint} frame={LOOK.frame} topPadding={ROOM_FOR_RAYS}>
                <View style={{ width: footprint, height: footprint }}>
                  <RankBackdrop look={LOOK} footprint={footprint} />
                  <RankBloom footprint={footprint} ratio={LOOK.bloom.size} color={color} opacity={bloom} />

                  <Animated.View style={{ width: footprint, height: footprint, transform: [{ scale: disc }] }}>
                    <LitDisc
                      size={footprint}
                      color={color}
                      decoration={{ ...LOOK.decoration, rankGeometry: true }}
                      rimColor={tintOnto(color, COLORS.white, LIGHT_RIM_AMOUNT)}
                      sheenStripe
                    >
                      <Animated.View
                        style={{ transform: [{ scale: glyph }] }}
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                      >
                        <SkillIcon skill={data.skillName} size={GLYPH_SIZE} color={COLORS.onAccent} />
                      </Animated.View>
                    </LitDisc>

                    {!reduceMotion && (
                      <View style={[styles.sheenClip, { top: discInset, left: discInset, width: discDiameter, height: discDiameter, borderRadius: discDiameter / 2 }]} pointerEvents="none">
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
                          transform: [{ scale: chargeFlight.interpolate({ inputRange: [0, 1], outputRange: [1, Math.min(LOOK.rings[0].scale, ringScaleLimit)] }) }],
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
                            transform: [{ scale: flight.interpolate({ inputRange: [0, 1], outputRange: [1, Math.min(LOOK.rings[index + 1].scale, ringScaleLimit)] }) }],
                          }}
                        />
                      ))}

                      <RankSparks waves={LOOK.sparks} color={color} goldColor={tintOnto(color, COLORS.white, LIGHTER_SPARK_AMOUNT)} startAfterMs={SNAP_AT_MS} />
                    </>
                  )}

                  <View style={[styles.pill, { left: (footprint - PILL_WIDTH) / 2, borderColor: color }]} accessible accessibilityLabel="Level 99">
                    <Text style={styles.pillLabel} maxFontSizeMultiplier={1}>LV</Text>
                    <NumberRoll from={data.previousLevel ?? 98} to={99} fontSize={PILL_NUMBER_SIZE} color={COLORS.white} startAfterMs={SNAP_AT_MS} instant={reduceMotion} />
                  </View>
                </View>

                <Animated.Text style={[styles.mono, { opacity: eyebrow }]} maxFontSizeMultiplier={1.2}>{plan.eyebrow}</Animated.Text>
                <LetterRise text={plan.title.replace(/ /g, NO_BREAK_SPACE)} fontSize={30} startAfterMs={SNAP_AT_MS + LOOK.at.title} instant={reduceMotion} />

                <Rise progress={sub}>
                  <Text style={[styles.mono, styles.sub]} maxFontSizeMultiplier={1.2}>{capturing ? "Level 99 reached" : plan.sub}</Text>
                </Rise>

                {plan.perksLine && (
                  <Rise progress={perks}>
                    <View style={hiddenWhileCapturing}>
                      <View style={styles.perkPanel}>
                        <Text style={styles.perkText} maxFontSizeMultiplier={1.2}>{plan.perksLine}</Text>
                      </View>
                    </View>
                  </Rise>
                )}

                {plan.rankLine && (
                  <Rise progress={rank}>
                    <View style={hiddenWhileCapturing}>
                      <Text style={styles.mono} maxFontSizeMultiplier={1.2}>{plan.rankLine}</Text>
                    </View>
                  </Rise>
                )}

                <Text style={[styles.wordmark, { opacity: capturing ? 1 : 0 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">Tamiro</Text>

                <Animated.View style={{ width: "100%", opacity: primary }}>
                  <View style={hiddenWhileCapturing}>
                    {plan.canPrestige
                      ? <CelebrationButton label="Prestige now" hint="Opens a confirmation. Nothing changes yet" color={buttonColor} onPress={prestigeNow} />
                      : <CelebrationButton label="Later" color={buttonColor} onPress={onDismiss} />}
                  </View>
                </Animated.View>

                <Animated.View style={{ width: "100%", opacity: secondary }}>
                  <View style={[hiddenWhileCapturing, styles.ghostRow]}>
                    {plan.canPrestige && <GhostButton label="Later" onPress={onDismiss} />}
                    <GhostButton label="Share" accessibilityLabel="Share this achievement" onPress={share} />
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
 * A skill that has just reached level 99, in its own colour and glyph. It offers the
 * Prestige confirmation without pushing, and waits for a tap.
 *
 * @param {{
 *   data: { skillName: string | null, previousLevel?: number, rankLevel?: number | null, prestigeLevelBefore?: number | null },
 *   onDismiss: () => void,
 *   onPrestigeNow: (skillName: string) => void,
 * }} props
 */
export default function SkillMasteredModal(props) {
  const reduceMotion = useReducedMotionResolved();
  if (reduceMotion === null) return null;
  return <SkillMasteredCard {...props} reduceMotion={reduceMotion} />;
}

const styles = StyleSheet.create({
  root: {
    flex:              1,
    paddingHorizontal: 28,
  },
  scroll:        { width: "100%" },
  scrollContent: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 24 },
  shareArea:     { width: "100%", maxWidth: 340, alignItems: "center" },
  sheenClip: {
    position:       "absolute",
    overflow:       "hidden",
    alignItems:     "center",
    justifyContent: "center",
  },
  sheenBand: { flex: 1, backgroundColor: "rgba(255,255,255,0.22)" },
  pill: {
    position:        "absolute",
    top:             PILL_TOP,
    width:           PILL_WIDTH,
    height:          PILL_HEIGHT,
    borderRadius:    PILL_HEIGHT / 2,
    borderWidth:     1.5,
    backgroundColor: COLORS.surface,
    flexDirection:   "row",
    alignItems:      "center",
    justifyContent:  "center",
  },
  pillLabel: { color: COLORS.textSoft, fontSize: 11, fontFamily: FONTS.mono },
  mono: {
    color:      COLORS.textSoft,
    fontSize:   13,
    fontFamily: FONTS.mono,
    textAlign:  "center",
  },
  // Two lines are reserved, so the shorter line shown during a share keeps the card's size.
  sub: { lineHeight: 19, minHeight: 38 },
  perkPanel: {
    width:             "100%",
    borderRadius:      12,
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.12)",
    backgroundColor:   "rgba(255,255,255,0.06)",
    paddingVertical:   10,
    paddingHorizontal: 12,
  },
  perkText: {
    color:      COLORS.white,
    fontSize:   13,
    lineHeight: 18,
    fontFamily: FONTS.semiBold,
    textAlign:  "center",
  },
  wordmark: {
    color:      "rgba(255,255,255,0.6)",
    fontSize:   12,
    fontFamily: FONTS.mono,
    marginTop:  4,
  },
  ghostRow: { flexDirection: "row", gap: 8 },
  ghost: {
    flex:           1,
    height:         44,
    borderRadius:   12,
    borderWidth:    1,
    borderColor:    "rgba(255,255,255,0.5)",
    alignItems:     "center",
    justifyContent: "center",
  },
  ghostText: {
    color:      "rgba(255,255,255,0.9)",
    fontSize:   14,
    fontFamily: FONTS.semiBold,
  },
});
