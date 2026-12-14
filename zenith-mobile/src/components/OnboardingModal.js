import React, { useState, useEffect, useRef } from "react";
import { View, Text, SafeAreaView, ScrollView, Animated, Easing, AccessibilityInfo, StyleSheet, useWindowDimensions } from "react-native";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import PopupCard from "./PopupCard";
import AppButton from "./AppButton";
import { LoopArt, StartArt, SkillsArt, DialArt } from "./TourArt";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import { useReducedMotionResolved } from "../hooks/useReducedMotion";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";
import { NEURAL_CLOCK_ROWS } from "../constants/neural";
import onboardingRefs from "../utils/onboardingRefs";
import { markOnboardingComplete } from "../services/api";

const SPOTLIGHT_PADDING   = 12;  // gap between the element's edge and the ring
const SCROLL_SETTLE_DELAY = 380; // ms to wait after a scroll before measuring
const CARD_GAP            = 8;   // the ring never runs closer than this to the card
const COMPACT_BELOW_HEIGHT = 700;

const CARD_FADE_MS = 220;
const STEP_FADE_MS = 150;
const RING_FADE_MS = 180;

// `spotlight` names the part of Home (a key in onboardingRefs) that gets a ring around it.
export const STEPS = [
  {
    id: "welcome",
    title: "Welcome to Tamiro",
    body: "Pick a task, start a timer, finish it. Every session earns XP and credits",
    primary: "Show me around",
  },
  {
    id: "missions",
    spotlight: "mission",
    title: "Start a session",
    body: "Name the task, choose a skill, set a length. Longer sessions pay more, and quitting early cuts the reward.",
    primary: "Next",
  },
  // No ring here: the card draws the twelve skills itself. Home's skill grid is the last thing
  // on the screen, so it cannot be scrolled clear of the card.
  {
    id: "skills",
    title: "Twelve skills to grow",
    body: "Each session trains one skill: Logic Flow, Vitality, Creativity and nine more. You choose before you start",
    primary: "Next",
  },
  {
    id: "clock",
    title: "Your day has a rhythm",
    body: "Rewards change with the hour. Your multiplier shows on the reward screen, and More has the full clock.",
    primary: "Start my first session",
  },
];

export const ONBOARDING_KEY = (userId) => `zenith_onboarded_${userId}`;

/** @param {{ step: string, accent: string, isCompact: boolean }} props */
function StepArt({ step, accent, isCompact }) {
  if (step === "welcome") return <LoopArt accent={accent} />;
  if (step === "missions") return <StartArt accent={accent} />;
  if (step === "skills") return <SkillsArt accent={accent} />;
  const now = new Date();
  return <DialArt accent={accent} hour={now.getHours() + now.getMinutes() / 60} size={isCompact ? 64 : 84} />;
}

// The first-run tour: four steps over the real Home screen. Mounted once at the navigator root
// (see AppNavigator), as a plain View and not a Modal, so the screen behind can still scroll to
// the part being pointed at.
export default function OnboardingModal({ visible, userId, onClose, navigation }) {
  const { accentColor } = useTheme() || {};
  const accent = accentColor || COLORS.accent;
  const { refreshToken } = useUser() || {};
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotionResolved();
  const isCompact = windowHeight < COMPACT_BELOW_HEIGHT;

  const [stepIndex, setStepIndex] = useState(0);
  const [spotlight, setSpotlight] = useState(/** @type {{ x: number, y: number, width: number, height: number } | null} */ (null));
  const [cardTop, setCardTop] = useState(/** @type {number | null} */ (null));

  const step = STEPS[stepIndex];
  const isLastStep = stepIndex === STEPS.length - 1;
  const cardRef = useRef(/** @type {import("react").ComponentRef<typeof View> | null} */ (null));

  const cardFade = useRef(new Animated.Value(0)).current;
  const stepFade = useRef(new Animated.Value(1)).current;
  const ringFade = useRef(new Animated.Value(0)).current;

  // Fades for the card once, then for each new step's words and for the ring when it lands.
  const fade = (value, duration) => {
    if (reduceMotion) {
      value.setValue(1);
      return;
    }
    value.setValue(0);
    Animated.timing(value, { toValue: 1, duration, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  };

  useEffect(() => {
    if (visible && reduceMotion !== null) fade(cardFade, CARD_FADE_MS);
  }, [visible, reduceMotion]);

  useEffect(() => {
    if (!visible || stepIndex === 0 || reduceMotion === null) return;
    fade(stepFade, STEP_FADE_MS);
  }, [stepIndex]);

  useEffect(() => {
    if (spotlight) fade(ringFade, RING_FADE_MS);
  }, [spotlight]);

  useEffect(() => {
    if (visible) AccessibilityInfo.announceForAccessibility(`${step.title}. Step ${stepIndex + 1} of ${STEPS.length}`);
  }, [visible, stepIndex]);

  // Scroll Home to the part this step points at, then measure it. If it cannot be found or
  // measured, the card simply shows over the full dimmer.
  useEffect(() => {
    setSpotlight(null);
    if (!visible || !step.spotlight) return undefined;

    const sectionY = onboardingRefs.sectionYs.current?.[step.spotlight];
    const homeScroll = onboardingRefs.dashboardScroll;
    if (sectionY == null || !homeScroll?.current) return undefined;
    homeScroll.current.scrollTo({ y: Math.max(0, sectionY - 16), animated: true });

    const timer = setTimeout(() => {
      onboardingRefs[step.spotlight]?.current?.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) setSpotlight({ x, y, width, height });
      });
    }, SCROLL_SETTLE_DELAY);
    return () => clearTimeout(timer);
  }, [stepIndex, visible]);

  const goHome = () => {
    if (navigation?.isReady?.()) navigation.navigate("Home");
  };

  // Remembered on the phone (instant, works offline) and on the account, so a reinstall or a
  // new device does not replay it. The account write is best-effort: the app also backfills it
  // on the next launch.
  const finish = async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY(userId), "1");
    refreshToken().then(markOnboardingComplete).catch(() => {});
    goHome();
    onClose();
  };

  const next = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isLastStep) {
      finish();
      return;
    }
    goHome();
    setStepIndex(index => index + 1);
  };

  const back = () => {
    goHome();
    setStepIndex(index => index - 1);
  };

  const measureCard = () => cardRef.current?.measureInWindow((_x, y) => setCardTop(y));

  if (!visible) return null;

  // The ring runs on under the card if the part it frames is taller than the room above it.
  let ring = null;
  if (spotlight) {
    const top = spotlight.y - SPOTLIGHT_PADDING;
    const wanted = spotlight.height + SPOTLIGHT_PADDING * 2;
    const room = cardTop === null ? wanted : Math.max(0, cardTop - CARD_GAP - top);
    ring = { top, left: spotlight.x - SPOTLIGHT_PADDING, width: spotlight.width + SPOTLIGHT_PADDING * 2, height: Math.min(wanted, room) };
  }

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: cardFade }]} pointerEvents="box-none" accessibilityViewIsModal>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {ring ? (
          <>
            <View style={[styles.dim, { top: 0, left: 0, right: 0, height: Math.max(0, ring.top) }]} />
            <View style={[styles.dim, { top: ring.top + ring.height, left: 0, right: 0, bottom: 0 }]} />
            <View style={[styles.dim, { top: ring.top, left: 0, width: Math.max(0, ring.left), height: ring.height }]} />
            <View style={[styles.dim, { top: ring.top, left: ring.left + ring.width, right: 0, height: ring.height }]} />
            <Animated.View testID="tour-ring" style={[styles.ring, ring, { borderColor: accent, shadowColor: accent, opacity: ringFade }]} />
          </>
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlay }]} />
        )}
      </View>

      {/* A step that points at something keeps its card at the bottom from the start, so nothing
          jumps when the measurement lands. */}
      <SafeAreaView style={[styles.column, step.spotlight ? styles.atBottom : styles.centred]} pointerEvents="box-none">
        <View ref={cardRef} onLayout={measureCard}>
          <PopupCard gutter={16} maxWidth={380} style={{ maxHeight: windowHeight * 0.7 }}>
            <View style={styles.topRow}>
              <Text style={styles.count} maxFontSizeMultiplier={1.2}>{`${stepIndex + 1} of ${STEPS.length}`}</Text>
              <AppButton label="Skip tour" variant="quiet" onPress={finish} style={styles.skip} />
            </View>

            <Animated.View style={[styles.stepHolder, { opacity: stepFade }]}>
              <ScrollView contentContainerStyle={styles.step} showsVerticalScrollIndicator={false}>
                <StepArt step={step.id} accent={accent} isCompact={isCompact} />
                <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.25}>{step.title}</Text>
                <Text style={styles.body} maxFontSizeMultiplier={1.25}>{step.body}</Text>

                {step.id === "clock" && NEURAL_CLOCK_ROWS.map(row => (
                  <View key={row.name} style={styles.clockRow} accessible accessibilityLabel={`${row.time}, ${row.name}, ${row.effect}`}>
                    <View style={[styles.clockBar, { backgroundColor: row.color }]} />
                    <Text style={styles.clockTime} maxFontSizeMultiplier={1.2}>{row.time}</Text>
                    <Text style={styles.clockName} maxFontSizeMultiplier={1.2}>{row.name}</Text>
                    <Text style={styles.clockEffect} maxFontSizeMultiplier={1.2}>{row.effect}</Text>
                  </View>
                ))}
              </ScrollView>
            </Animated.View>

            <View style={styles.buttons}>
              {stepIndex > 0 && <AppButton label="Back" variant="quiet" onPress={back} />}
              <View style={styles.primary}>
                <AppButton
                  label={step.primary}
                  accessibilityLabel={`${step.primary}, step ${stepIndex + 1} of ${STEPS.length}`}
                  onPress={next}
                />
              </View>
            </View>

            {/* Position and width show the progress, not colour alone; the count above says it in words. */}
            <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {STEPS.map((item, index) => (
                <View
                  key={item.id}
                  style={[
                    styles.segment,
                    index < stepIndex && { backgroundColor: accent },
                    index === stepIndex && { backgroundColor: accent, width: 24 },
                  ]}
                />
              ))}
            </View>
          </PopupCard>
        </View>
      </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dim:  { position: "absolute", backgroundColor: SURFACE.overlay },
  ring: { position: "absolute", borderWidth: 2, borderRadius: 14, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.9, shadowRadius: 14 },

  column:   { flex: 1 },
  atBottom: { justifyContent: "flex-end", paddingBottom: 16 },
  centred:  { justifyContent: "center" },

  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: -8 },
  count:  { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.mono },
  skip:   { marginRight: -12 },

  stepHolder: { flexShrink: 1 },
  step:       { gap: 12 },
  title:      { color: COLORS.white, fontSize: 22, fontFamily: FONTS.black },
  body:       { color: COLORS.textSoft, fontSize: 16, lineHeight: 24, fontFamily: FONTS.regular },

  clockRow:    { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 32 },
  clockBar:    { width: 3, height: 26, borderRadius: 2 },
  clockTime:   { width: 96, color: COLORS.white, fontSize: 12, fontFamily: FONTS.mono },
  clockName:   { flex: 1, color: COLORS.white, fontSize: 14, fontFamily: FONTS.semiBold },
  clockEffect: { color: COLORS.textSoft, fontSize: 13, fontFamily: FONTS.regular },

  buttons: { flexDirection: "row", alignItems: "center", gap: 8 },
  primary: { flex: 1 },

  progress: { flexDirection: "row", justifyContent: "center", gap: 6 },
  segment:  { width: 12, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.4)" },
});
