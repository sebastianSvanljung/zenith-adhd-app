import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal, View, Text, Pressable, ScrollView, TouchableOpacity, Animated, Easing,
  StyleSheet, AccessibilityInfo, useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useAudioPlayer } from "expo-audio";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotionResolved } from "../hooks/useReducedMotion";
import { useShareWordmark } from "../hooks/useShareWordmark";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";
import { CREDITS_ICON } from "../constants/currency";
import { colorFor } from "../constants/achievementLook";
import { PRESTIGE_LOOK as LOOK } from "../constants/prestigeLook";
import { SKILL_MASTERED_LOOK } from "../constants/skillMasteredLook";
import { prestigeSceneFor, sealText } from "../utils/prestigeScene";
import { prestigeButtonColor } from "../utils/skillCardLook";
import { tintOnto } from "../utils/tintOnto";
import { timeTo, CHARGE_STARTS_AT_MS } from "../utils/rankArrivalMotion";
import { CelebrationCard, CelebrationButton } from "./CelebrationCard";
import LitDisc from "./LitDisc";
import NumberRoll from "./NumberRoll";
import ChargeRing from "./ChargeRing";
import RankSparks from "./RankSparks";
import LetterRise from "./LetterRise";
import SkillIcon from "./SkillIcon";
import LaurelBranch, { LAUREL_AREA_SHARE } from "./LaurelBranch";
import AchievementMedallion from "./AchievementMedallion";
import { RankBackdrop, RankBloom, SparkleStars } from "./RankBackdrop";

const REDUCED_FADE_MS      = 150;
const CARD_RISE            = 24;
const ROW_RISE             = 6;
const ROW_FADE_MS          = 220;
const FLIP_MS              = 240;
const POP_MS               = 90;
const LAUREL_TURN_DEGREES  = 26;
const GOLD_RING_SCALE      = 2.2;
const SECOND_RING_SCALE    = 2;
const CHARGE_RING_SHARE    = 1.04;
const CHARGE_SVG_SHARE     = 1.12;
const DISC_SHARE           = 0.76;
const PILL_WIDTH           = 80;
const PILL_HEIGHT          = 28;
const PILL_CENTRE_SHARE    = 0.88;
const PILL_NUMBER_SIZE     = 18;
const FLASH_PEAK           = 0.22;
const LIGHT_RIM_AMOUNT     = 0.45;
const MEDALLION_SIZE       = 44;
const NO_BREAK_SPACE       = " ";

const HAPTIC_IMPACT = { light: "Light", medium: "Medium", heavy: "Heavy" };

// Prestige's own sound: the Mythic loot sound followed by a longer, softer ring.
const PRESTIGE_SOUND = require("../../assets/prestige-sound.wav");

function playTap(style) {
  if (style === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle[HAPTIC_IMPACT[style]]);
}

// Mounted as long as the celebration is, so skipping the animation lets the sound run.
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

// One reward under the bonus panel: an icon, a line and an optional detail.
function RewardRow({ icon, title, detail = null, titleStyle = null, compact }) {
  return (
    <View
      style={[styles.row, { minHeight: compact ? 36 : 40 }]}
      accessible
      accessibilityLabel={[title, detail].filter(Boolean).join(", ")}
    >
      <View style={styles.rowIcon}>{icon}</View>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, titleStyle]} maxFontSizeMultiplier={1.2}>{title}</Text>
        {detail && <Text style={styles.rowDetail} maxFontSizeMultiplier={1.2}>{detail}</Text>}
      </View>
    </View>
  );
}

// One side of the disc. The two turn as one: the front leaves edge-on half way through, and
// the back arrives from that same edge.
function FlipFace({ flip, side, children }) {
  const isFront = side === "front";
  return (
    <Animated.View style={[StyleSheet.absoluteFill, {
      opacity:   flip.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: isFront ? [1, 1, 0, 0] : [0, 0, 1, 1] }),
      transform: [
        { perspective: 800 },
        { rotateY: flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: isFront ? ["0deg", "90deg", "90deg"] : ["-90deg", "-90deg", "0deg"] }) },
      ],
    }]}>
      {children}
    </Animated.View>
  );
}

// A laurel branch swinging in from `turn` degrees open until it is in place.
function ClosingLaurel({ progress, turn, footprint, mirrored = false }) {
  const offset = (footprint - footprint * LAUREL_AREA_SHARE) / 2;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute", left: offset, top: offset,
        opacity:   progress,
        transform: [
          { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: [`${turn}deg`, "0deg"] }) },
          { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] }) },
        ],
      }}
    >
      <LaurelBranch footprint={footprint} mirrored={mirrored} />
    </Animated.View>
  );
}

function useAnimatedValue(start) {
  return useRef(new Animated.Value(start)).current;
}

// The card itself. With `still` everything is simply in place; `fadeInMs` is how the
// still card arrives under Reduce Motion.
function PrestigeCard({ scene, skillName, still, fadeInMs, compact, onDismiss }) {
  const { accentColor } = useTheme() || {};
  const themeAccent = accentColor || COLORS.accent;
  const color       = SKILL_COLORS[skillName.toUpperCase()] ?? themeAccent;
  const buttonColor = prestigeButtonColor(color, themeAccent);
  const size        = LOOK.stage[compact ? "compact" : "regular"];
  const { footprint } = size;
  const seal        = sealText(scene.level, compact);

  const { wordmarkVisible: capturing, shareWithWordmark } = useShareWordmark();
  const shareRef = useRef(null);
  const share    = () => { shareWithWordmark(shareRef, "Share your Prestige"); };

  const rest  = still ? 1 : 0;
  const overlayOpacity = useAnimatedValue(still && !fadeInMs ? 1 : 0);
  const card       = useAnimatedValue(still && !fadeInMs ? 1 : 0);
  const charge     = useAnimatedValue(0);
  const disc       = useAnimatedValue(1);
  const flip       = useAnimatedValue(rest);
  const flash      = useAnimatedValue(0);
  const bloom      = useAnimatedValue(still ? LOOK.bloom.rest : LOOK.bloom.start);
  const laurels    = useAnimatedValue(rest);
  const rays       = useAnimatedValue(rest);
  const topWash    = useAnimatedValue(rest);
  const innerLine  = useAnimatedValue(rest);
  const sheen      = useAnimatedValue(0);
  const goldRing   = useAnimatedValue(rest);
  const secondRing = useAnimatedValue(rest);
  const eyebrow    = useAnimatedValue(rest);
  const sub        = useAnimatedValue(rest);
  const bonus      = useAnimatedValue(rest);
  const immunity   = useAnimatedValue(rest);
  const credits    = useAnimatedValue(rest);
  const award      = useAnimatedValue(rest);
  const medallion  = useAnimatedValue(1);
  const buttons    = useAnimatedValue(rest);
  const stars      = useRef(Array.from({ length: LOOK.sparkles.count }, () => new Animated.Value(rest))).current;
  const corners    = useRef(Array.from({ length: 4 }, () => new Animated.Value(rest))).current;

  useEffect(() => {
    if (still) {
      if (!fadeInMs) return undefined;
      const fade = Animated.parallel([
        timeTo(overlayOpacity, 1, { duration: fadeInMs }),
        timeTo(card, 1, { duration: fadeInMs }),
      ]);
      fade.start();
      return () => fade.stop();
    }

    const { at, igniteAt } = LOOK;
    const arrive = (target, delay, duration = ROW_FADE_MS) => timeTo(target, 1, { delay, duration });

    const animations = Animated.parallel([
      timeTo(overlayOpacity, 1, { duration: 300 }),
      timeTo(card, 1, { duration: 400 }),
      timeTo(charge, 1, { delay: CHARGE_STARTS_AT_MS, duration: LOOK.chargeMs, easing: Easing.in(Easing.quad), native: false }),
      Animated.sequence([
        Animated.delay(CHARGE_STARTS_AT_MS),
        timeTo(disc, LOOK.dip, { duration: LOOK.chargeMs, easing: Easing.in(Easing.quad) }),
        Animated.delay(FLIP_MS),
        timeTo(disc, LOOK.pop, { duration: POP_MS }),
        Animated.spring(disc, { toValue: 1, tension: 90, friction: 7, useNativeDriver: true }),
      ]),
      timeTo(flip, 1, { delay: at.flip, duration: FLIP_MS, easing: Easing.inOut(Easing.quad) }),
      Animated.sequence([
        Animated.delay(igniteAt),
        timeTo(flash, FLASH_PEAK, { duration: 80 }),
        timeTo(flash, 0, { duration: 520 }),
      ]),
      Animated.sequence([
        Animated.delay(igniteAt),
        timeTo(bloom, LOOK.bloom.peak, { duration: 120 }),
        timeTo(bloom, LOOK.bloom.rest, { duration: 700 }),
      ]),
      arrive(goldRing, igniteAt, 700),
      arrive(secondRing, at.secondRing, 700),
      arrive(laurels, igniteAt, 420),
      arrive(rays, igniteAt, 500),
      arrive(topWash, at.topWash, 600),
      arrive(innerLine, at.topWash, 400),
      arrive(eyebrow, at.eyebrow),
      timeTo(sheen, 1, { delay: at.sheen, duration: 500, easing: Easing.linear }),
      ...stars.map((star, index) => arrive(star, at.stars + index * at.starStagger, 360)),
      ...corners.map((corner, index) => arrive(corner, at.corners + index * at.cornerStagger, 300)),
      arrive(sub, at.sub),
      arrive(bonus, at.bonus),
      arrive(immunity, at.immunity),
      arrive(credits, at.credits),
      arrive(award, at.achievement),
      Animated.sequence([
        Animated.delay(at.medallion),
        timeTo(medallion, 0.85, { duration: 0 }),
        timeTo(medallion, 1.08, { duration: 150 }),
        timeTo(medallion, 1, { duration: 110 }),
      ]),
      arrive(buttons, at.buttons, 200),
    ]);
    animations.start();
    return () => animations.stop();
  }, []);

  const discTop      = size.centreY - footprint / 2;
  const discDiameter = footprint * DISC_SHARE;
  const discInset    = (footprint - discDiameter) / 2;
  const chargeSize   = footprint * CHARGE_SVG_SHARE;
  const ringSize     = footprint * CHARGE_RING_SHARE;
  const rimColor     = tintOnto(color, COLORS.white, LIGHT_RIM_AMOUNT);
  const sheenShift   = sheen.interpolate({ inputRange: [0, 1], outputRange: [-discDiameter, discDiameter] });

  // While the picture is taken the buttons go and the app's name appears.
  const buttonRowOpacity = capturing ? 0 : 1;

  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlayDeep, opacity: overlayOpacity }]} />
      {!still && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: COLORS.gold, opacity: flash }]} />}

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Animated.View
          accessibilityViewIsModal
          style={[styles.shareArea, {
            opacity:   card,
            transform: [{ translateY: still ? 0 : card.interpolate({ inputRange: [0, 1], outputRange: [CARD_RISE, 0] }) }],
          }]}
        >
          <View ref={shareRef} collapsable={false} style={styles.shareArea}>
            <CelebrationCard
              color={color} maxWidth={LOOK.maxWidth} tint={LOOK.tint} frame={LOOK.frame} topWash topPadding={size.topPadding}
              topWashReveal={topWash} innerLineReveal={innerLine} cornerReveals={corners}
            >
              <View style={[styles.content, { gap: size.gap }]}>
                <View style={{ width: footprint, height: size.height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <View style={{ position: "absolute", top: discTop, width: footprint, height: footprint }}>
                    <Animated.View
                      pointerEvents="none"
                      style={[StyleSheet.absoluteFill, { opacity: rays, transform: [{ scale: rays.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}
                    >
                      <RankBackdrop look={LOOK} footprint={footprint} />
                    </Animated.View>
                    <RankBloom footprint={footprint} ratio={LOOK.bloom.size} color={color} opacity={bloom} />

                    <ClosingLaurel progress={laurels} turn={-LAUREL_TURN_DEGREES} footprint={footprint} />
                    <ClosingLaurel progress={laurels} turn={LAUREL_TURN_DEGREES} footprint={footprint} mirrored />

                    <SparkleStars sparkles={LOOK.sparkles} footprint={footprint} reveals={stars} />

                    <Animated.View style={{ width: footprint, height: footprint, transform: [{ scale: disc }] }}>
                      {!still && (
                        <FlipFace flip={flip} side="front">
                          <LitDisc size={footprint} color={color} decoration={{ ...SKILL_MASTERED_LOOK.decoration, rankGeometry: true }} rimColor={rimColor} sheenStripe>
                            <SkillIcon skill={skillName} size={size.glyph} color={COLORS.onAccent} />
                          </LitDisc>
                          <View style={[styles.pill, { left: (footprint - PILL_WIDTH) / 2, top: footprint * PILL_CENTRE_SHARE - PILL_HEIGHT / 2, borderColor: color }]}>
                            <Text style={styles.pillLabel} maxFontSizeMultiplier={1}>LV</Text>
                            <NumberRoll from={99} to={1} fontSize={PILL_NUMBER_SIZE} color={COLORS.white} startAfterMs={LOOK.at.levelRoll} />
                          </View>
                        </FlipFace>
                      )}

                      <FlipFace flip={flip} side="back">
                        <LitDisc size={footprint} color={color} decoration={{ ...LOOK.sealDecoration, rankGeometry: true }} rimColor={rimColor} sheenStripe>
                          <Text
                            style={[styles.numeral, { fontSize: seal.fontSize, width: discDiameter - 10 }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            maxFontSizeMultiplier={1}
                          >
                            {seal.text}
                          </Text>
                        </LitDisc>
                        {!still && (
                          <View style={[styles.sheenClip, { top: discInset, left: discInset, width: discDiameter, height: discDiameter, borderRadius: discDiameter / 2 }]} pointerEvents="none">
                            <Animated.View style={{ width: "40%", height: "140%", transform: [{ translateX: sheenShift }, { rotate: "20deg" }] }}>
                              <View style={styles.sheenBand} />
                            </Animated.View>
                          </View>
                        )}
                      </FlipFace>
                    </Animated.View>

                    {!still && (
                      <>
                        <Animated.View
                          pointerEvents="none"
                          style={{
                            position: "absolute", left: (footprint - chargeSize) / 2, top: (footprint - chargeSize) / 2,
                            opacity:   goldRing.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                            transform: [{ scale: goldRing.interpolate({ inputRange: [0, 1], outputRange: [1, GOLD_RING_SCALE] }) }],
                          }}
                        >
                          <ChargeRing footprint={footprint} color={COLORS.gold} charge={charge} />
                        </Animated.View>
                        <Animated.View
                          pointerEvents="none"
                          style={{
                            position: "absolute", left: (footprint - ringSize) / 2, top: (footprint - ringSize) / 2,
                            width: ringSize, height: ringSize, borderRadius: ringSize / 2, borderWidth: 2, borderColor: color,
                            opacity:   secondRing.interpolate({ inputRange: [0, 0.001, 1], outputRange: [0, 0.7, 0] }),
                            transform: [{ scale: secondRing.interpolate({ inputRange: [0, 1], outputRange: [1, SECOND_RING_SCALE] }) }],
                          }}
                        />
                        <RankSparks waves={LOOK.sparks} color={color} goldColor={COLORS.gold} startAfterMs={LOOK.igniteAt} />
                      </>
                    )}
                  </View>
                </View>

                <Animated.Text style={[styles.mono, { opacity: eyebrow }]} maxFontSizeMultiplier={1.2}>{scene.eyebrow}</Animated.Text>
                <LetterRise text={scene.skill.replace(/ /g, NO_BREAK_SPACE)} fontSize={size.title} startAfterMs={LOOK.at.title} instant={still} />
                <Rise progress={sub}>
                  <Text style={styles.mono} maxFontSizeMultiplier={1.2}>{scene.sub}</Text>
                </Rise>

                <Rise progress={bonus}>
                  <View
                    style={[styles.bonusPanel, { minHeight: compact ? 48 : 56 }]}
                    accessible
                    accessibilityLabel={`${scene.bonus.percent} ${scene.bonus.name}, ${scene.bonus.detail}`}
                  >
                    <Text style={[styles.bonusPercent, { fontSize: compact ? 30 : 34 }]} maxFontSizeMultiplier={1.2}>{scene.bonus.percent}</Text>
                    <View style={styles.rowText}>
                      <Text style={styles.bonusName} maxFontSizeMultiplier={1.2}>{scene.bonus.name}</Text>
                      <Text style={styles.rowDetail} maxFontSizeMultiplier={1.2}>{scene.bonus.detail}</Text>
                    </View>
                  </View>
                </Rise>

                {scene.immunity && (
                  <Rise progress={immunity}>
                    <RewardRow compact={compact} title={scene.immunity.title} detail={scene.immunity.detail} icon={<Ionicons name="moon" size={20} color={COLORS.white} />} />
                  </Rise>
                )}
                {scene.credits && (
                  <Rise progress={credits}>
                    <RewardRow compact={compact} title={scene.credits} titleStyle={styles.creditsText} icon={<Text style={styles.creditsIcon}>{CREDITS_ICON}</Text>} />
                  </Rise>
                )}
                {scene.achievement && (
                  <Rise progress={award}>
                    <View
                      style={[styles.row, styles.achievementRow]}
                      accessible
                      accessibilityLabel={[scene.achievement.title, scene.achievement.detail, scene.achievement.more].filter(Boolean).join(", ")}
                    >
                      <Animated.View style={{ transform: [{ scale: medallion }] }}>
                        <AchievementMedallion
                          achievementKey={scene.achievement.key}
                          category={scene.achievement.category}
                          rarity={scene.achievement.rarity}
                          state="lit"
                          accentColor={colorFor(scene.achievement.key, themeAccent)}
                          size={MEDALLION_SIZE}
                        />
                      </Animated.View>
                      <View style={styles.rowText}>
                        <Text style={styles.rowTitle} maxFontSizeMultiplier={1.2}>{scene.achievement.title}</Text>
                        <Text style={styles.rowDetail} maxFontSizeMultiplier={1.2}>{scene.achievement.detail}</Text>
                        {scene.achievement.more && <Text style={styles.rowDetail} maxFontSizeMultiplier={1.2}>{scene.achievement.more}</Text>}
                      </View>
                    </View>
                  </Rise>
                )}

                <Text style={[styles.wordmark, { opacity: capturing ? 1 : 0 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">Tamiro</Text>

                <Animated.View style={{ width: "100%", opacity: buttons }}>
                  <View style={[styles.buttonRow, { opacity: buttonRowOpacity }]}>
                    <TouchableOpacity style={styles.shareButton} onPress={share} accessibilityRole="button" accessibilityLabel="Share your Prestige">
                      <Text style={styles.shareText} maxFontSizeMultiplier={1.2}>Share</Text>
                    </TouchableOpacity>
                    <View style={styles.continueSlot}>
                      <CelebrationButton label="Continue" color={buttonColor} onPress={onDismiss} />
                    </View>
                  </View>
                </Animated.View>
              </View>
            </CelebrationCard>
          </View>
        </Animated.View>
      </ScrollView>
    </>
  );
}

// One celebration from opening to closing: its sound, its haptics, what VoiceOver hears,
// and whether it is still playing.
function PrestigeShow({ prestige, onDismiss, reduceMotion }) {
  const { height } = useWindowDimensions();
  const compact = height < LOOK.compactBelowHeight;
  const scene = useMemo(() => prestigeSceneFor(prestige), []);

  const [skipped, setSkipped]   = useState(false);
  const [finished, setFinished] = useState(reduceMotion);
  const timers = useRef([]);
  const stopTimers = () => timers.current.forEach(clearTimeout);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(scene.announcement);

    const lead = reduceMotion ? LOOK.reducedHapticLead : 0;
    timers.current = LOOK.haptics.map(tap => setTimeout(() => playTap(tap.style), tap.at - lead));
    if (!reduceMotion) timers.current.push(setTimeout(() => setFinished(true), LOOK.finishedAt));

    return stopTimers;
  }, []);

  const skip = () => {
    stopTimers();
    setSkipped(true);
    setFinished(true);
  };

  return (
    <Modal transparent animationType="none" visible onRequestClose={onDismiss}>
      <View style={styles.root} onAccessibilityEscape={onDismiss}>
        <PrestigeSound delayMs={reduceMotion ? 0 : LOOK.soundAt} />
        <PrestigeCard
          key={skipped ? "skipped" : "playing"}
          scene={scene}
          skillName={prestige.skillName}
          still={reduceMotion || skipped}
          fadeInMs={reduceMotion ? REDUCED_FADE_MS : 0}
          compact={compact}
          onDismiss={onDismiss}
        />
        {/* While it plays, a tap anywhere jumps to the end. It also keeps the buttons that
            are still invisible from being pressed. */}
        {!finished && <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={skip} testID="prestige-skip" />}
      </View>
    </Modal>
  );
}

/**
 * The celebration after a skill is prestiged. It says only what the server paid, and
 * stays until Continue.
 *
 * @param {{
 *   skillName?: string, prestigeLevel?: number, creditReward?: number, redzoneImmunity?: boolean,
 *   achievements?: { key: string, title: string, category: string, lootRarity?: string | null }[],
 *   onDismiss: () => void,
 * }} props
 */
export default function PrestigeCinematic({ onDismiss, ...prestige }) {
  const reduceMotion = useReducedMotionResolved();
  if (!prestige.skillName || reduceMotion === null) return null;

  // Keyed, so a later Prestige starts fresh instead of where the last one ended.
  return <PrestigeShow key={`${prestige.skillName}-${prestige.prestigeLevel}`} prestige={prestige} onDismiss={onDismiss} reduceMotion={reduceMotion} />;
}

const styles = StyleSheet.create({
  root:          { flex: 1 },
  scroll:        { width: "100%" },
  scrollContent: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, paddingVertical: 20 },
  shareArea:     { width: "100%", maxWidth: 360, alignItems: "center" },
  content:       { width: "100%", alignItems: "center" },

  pill: {
    position:        "absolute",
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
  numeral:   { color: COLORS.onAccent, fontFamily: FONTS.monoBold, textAlign: "center" },
  sheenClip: {
    position:       "absolute",
    overflow:       "hidden",
    alignItems:     "center",
    justifyContent: "center",
  },
  sheenBand: { flex: 1, backgroundColor: "rgba(255,255,255,0.22)" },

  mono: {
    color:      COLORS.textSoft,
    fontSize:   13,
    lineHeight: 18,
    fontFamily: FONTS.mono,
    textAlign:  "center",
  },
  bonusPanel: {
    width:             "100%",
    flexDirection:     "row",
    alignItems:        "center",
    gap:               14,
    borderRadius:      12,
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.12)",
    backgroundColor:   "rgba(255,255,255,0.06)",
    paddingHorizontal: 14,
    paddingVertical:   6,
  },
  bonusPercent: { color: COLORS.white, fontFamily: FONTS.monoBold },
  bonusName:    { color: COLORS.white, fontSize: 15, fontFamily: FONTS.semiBold },
  row: {
    width:          "100%",
    flexDirection:  "row",
    alignItems:     "center",
    gap:            12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  achievementRow: { minHeight: 52, gap: 10 },
  rowIcon:      { width: 24, alignItems: "center" },
  rowText:      { flex: 1 },
  rowTitle:     { color: COLORS.white, fontSize: 14, fontFamily: FONTS.semiBold },
  rowDetail:    { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.mono },
  creditsIcon:  { color: COLORS.gold, fontSize: 18, fontFamily: FONTS.monoBold },
  creditsText:  { color: COLORS.gold, fontSize: 15, fontFamily: FONTS.monoBold },
  wordmark: {
    color:      "rgba(255,255,255,0.6)",
    fontSize:   12,
    fontFamily: FONTS.mono,
  },
  // CelebrationButton carries its own top margin, so Share takes the same one.
  buttonRow:    { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  continueSlot: { flex: 1 },
  shareButton: {
    width:          96,
    height:         52,
    borderRadius:   12,
    borderWidth:    1,
    borderColor:    "rgba(255,255,255,0.5)",
    alignItems:     "center",
    justifyContent: "center",
  },
  shareText: { color: "rgba(255,255,255,0.9)", fontSize: 14, fontFamily: FONTS.semiBold },
});
