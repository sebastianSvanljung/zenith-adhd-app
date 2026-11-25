import React, { useEffect, useRef, useState } from "react";
import { View, Text, Linking, Animated, Easing, AccessibilityInfo, StyleSheet, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import LaunchMark, { LAUNCH_MARK_WIDTH, LAUNCH_MARK_HEIGHT } from "./LaunchMark";
import AuroraBands from "./AuroraBands";
import PopupCard from "./PopupCard";
import AppButton from "./AppButton";
import SoftGlow from "./SoftGlow";
import { COLORS, AURORA_NIGHT } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { STARS } from "../constants/sky";
import { useReducedMotionResolved } from "../hooks/useReducedMotion";
import {
  LAUNCH_TONE_CEILING, LAUNCH_RAMP_MS, LAUNCH_SLOW_AFTER_MS, LAUNCH_REDUCED_MOTION_TONE, LAUNCH_FINISH_MS,
  LAUNCH_FADE_DELAY_MS, LAUNCH_FADE_MS, LAUNCH_FLARE_MS, LAUNCH_FLARE_DELAY_MS, LAUNCH_FLARE_SCALE, LAUNCH_VEIL_REDUCED_MS,
} from "../utils/launchTone";

const SUPPORT_EMAIL   = "contact@tamiroapp.org";
const SUPPORT_MAILTO  = `mailto:${SUPPORT_EMAIL}?subject=Suspended%20account`;

const BAND_ARRIVAL_MS = 700;
const BANDS_DIMMED    = 0.6;
const ERROR_SHIFT_MS  = 300;
const CARD_FADE_MS    = 200;
const ERROR_LIFT_SHARE = 0.2;
const ERROR_LIFT_MAX   = 170;
const CARD_GAP_BELOW_MARK = 26;
const SLOW_NOTE_GAP    = 40;

const HALO_SIZE       = 320;
const HALO_PEAK       = 0.5;
const BREATH_CYCLES   = 5;
const BREATH_HALF_MS  = 800;
const BREATH_LOW      = 0.5;
const BREATH_HELD     = 0.75;

const STAR_OPACITY    = 0.6;

// The launch and sign-in screen, drawn in the icon's own world: the indigo night sky, the aurora
// arriving over it, and the T of the icon filling with white from the bottom while the app loads.
//
// States: loading (the default), slow (still loading after 8 seconds), and error, when the
// person's data could not be loaded. `idle` is the copy rendered underneath the native splash
// while the fonts load: the gray T and nothing animating, so no timers run where nobody looks.
// `leaving` is the hand-off: the same screen, kept over the finished app. The T carries on from
// wherever it is to white, the glow flares once, and the whole layer dissolves away. It is never
// replaced by a copy, because a swap shows the app bare for a frame. `startTone` is only for a
// screen that is mounted already leaving (the Debug preview). It takes no touches.
//
// error: { kind: "failed" | "banned", message?: string }. "failed" can be retried (offline,
// server trouble); "banned" is a suspended account, which can only email support or sign out.
/** @param {{ idle?: boolean, leaving?: boolean, startTone?: number, error?: { kind: "failed" | "banned", message?: string } | null, onRetry?: () => void, onSignOut?: () => void }} props */
export default function LoadingScreen({ idle = false, leaving = false, startTone = 0, error = null, onRetry, onSignOut }) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotionResolved();
  const [slow, setSlow] = useState(false);

  const tone       = useRef(new Animated.Value(leaving ? startTone : 0)).current;
  const bands      = useRef(new Animated.Value(leaving ? 1 : 0)).current;
  const lift       = useRef(new Animated.Value(0)).current;
  const cardFade   = useRef(new Animated.Value(0)).current;
  const breath     = useRef(new Animated.Value(leaving ? BREATH_HELD : 1)).current;
  const flare      = useRef(new Animated.Value(0)).current;
  const exit       = useRef(new Animated.Value(1)).current;
  const haloOpacity = useRef(Animated.multiply(Animated.add(Animated.multiply(tone, HALO_PEAK), Animated.multiply(flare, HALO_PEAK)), breath)).current;
  const flareScale  = flare.interpolate({ inputRange: [0, 1], outputRange: [1, LAUNCH_FLARE_SCALE] });

  const hasError = Boolean(error);
  const isBanned = error?.kind === "banned";
  const liftDistance = Math.min(windowHeight * ERROR_LIFT_SHARE, ERROR_LIFT_MAX);

  useEffect(() => {
    if (idle || leaving || reduceMotion === null) return undefined;

    if (hasError) {
      setSlow(false);
      AccessibilityInfo.announceForAccessibility(isBanned ? "This account is suspended" : "Can't reach Tamiro");
      if (reduceMotion) {
        tone.setValue(0);
        bands.setValue(BANDS_DIMMED);
        lift.setValue(1);
        cardFade.setValue(1);
        return undefined;
      }
      const settle = Animated.parallel([
        Animated.timing(tone,  { toValue: 0, duration: ERROR_SHIFT_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(bands, { toValue: BANDS_DIMMED, duration: ERROR_SHIFT_MS, useNativeDriver: true }),
        Animated.timing(lift,  { toValue: 1, duration: ERROR_SHIFT_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(cardFade, { toValue: 1, duration: CARD_FADE_MS, useNativeDriver: true }),
      ]);
      settle.start();
      return () => settle.stop();
    }

    // Loading, and again after a retry: the T starts over from gray and the 8 second clock restarts.
    setSlow(false);
    lift.setValue(0);
    cardFade.setValue(0);
    const slowTimer = setTimeout(() => {
      setSlow(true);
      AccessibilityInfo.announceForAccessibility("Still connecting");
    }, LAUNCH_SLOW_AFTER_MS);

    if (reduceMotion) {
      tone.setValue(LAUNCH_REDUCED_MOTION_TONE);
      bands.setValue(1);
      breath.setValue(BREATH_HELD);
      return () => clearTimeout(slowTimer);
    }

    tone.setValue(0);
    breath.setValue(1);
    const arrival = Animated.parallel([
      Animated.timing(tone,  { toValue: LAUNCH_TONE_CEILING, duration: LAUNCH_RAMP_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(bands, { toValue: 1, duration: BAND_ARRIVAL_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    // The glow breathes for the first few seconds only, then holds, so a long wait costs no battery.
    const breathing = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: BREATH_LOW, duration: BREATH_HALF_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 1, duration: BREATH_HALF_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
      { iterations: BREATH_CYCLES },
    );
    arrival.start();
    breathing.start();

    return () => {
      clearTimeout(slowTimer);
      arrival.stop();
      breathing.stop();
    };
  }, [idle, leaving, hasError, isBanned, reduceMotion]);

  // The hand-off: white, one flare, and the whole layer melting into the sky below.
  useEffect(() => {
    if (!leaving || reduceMotion === null) return undefined;

    if (reduceMotion) {
      tone.setValue(1);
      const melt = Animated.timing(exit, { toValue: 0, duration: LAUNCH_VEIL_REDUCED_MS, easing: Easing.linear, useNativeDriver: true });
      melt.start();
      return () => melt.stop();
    }

    const finish = Animated.parallel([
      Animated.timing(tone,  { toValue: 1, duration: LAUNCH_FINISH_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(LAUNCH_FLARE_DELAY_MS),
        Animated.timing(flare, { toValue: 1, duration: LAUNCH_FLARE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(LAUNCH_FADE_DELAY_MS),
        Animated.timing(exit, { toValue: 0, duration: LAUNCH_FADE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]),
    ]);
    finish.start();
    return () => finish.stop();
  }, [leaving, reduceMotion]);

  useEffect(() => {
    if (slow) breath.setValue(BREATH_HELD);
  }, [slow]);

  const markLeft = (windowWidth - LAUNCH_MARK_WIDTH) / 2;
  const markTop  = windowHeight / 2 - LAUNCH_MARK_HEIGHT / 2;
  const markLift = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -liftDistance] });
  const cardTop  = windowHeight / 2 - liftDistance + LAUNCH_MARK_HEIGHT / 2 + CARD_GAP_BELOW_MARK;

  return (
    <Animated.View
      style={[styles.root, { opacity: exit }]}
      testID={leaving ? "launch-veil" : "loading-screen"}
      pointerEvents={leaving ? "none" : "auto"}
      accessible={!hasError && !leaving}
      accessibilityRole={hasError || leaving ? undefined : "progressbar"}
      accessibilityLabel={hasError || leaving ? undefined : "Loading Tamiro"}
      accessibilityElementsHidden={leaving}
      importantForAccessibility={leaving ? "no-hide-descendants" : "auto"}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LinearGradient colors={AURORA_NIGHT} style={StyleSheet.absoluteFill} />
        {STARS.map(star => (
          <View
            key={star.id}
            style={{
              position: "absolute",
              left: star.xFraction * windowWidth,
              top: star.yFraction * windowHeight,
              width: star.size,
              height: star.size,
              borderRadius: star.size / 2,
              backgroundColor: COLORS.white,
              opacity: STAR_OPACITY,
            }}
          />
        ))}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: bands }]}>
          <AuroraBands visibility={1} />
        </Animated.View>
        <View style={[StyleSheet.absoluteFill, styles.shade]} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: COLORS.accent + "0e" }]} />

        <Animated.View style={[styles.halo, { left: windowWidth / 2 - HALO_SIZE / 2, top: windowHeight / 2 - HALO_SIZE / 2, opacity: haloOpacity, transform: [{ translateY: markLift }, { scale: flareScale }] }]}>
          <Svg width={HALO_SIZE} height={HALO_SIZE}>
            <Defs>
              <RadialGradient id="launchHalo" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor={COLORS.accent} stopOpacity={1} />
                <Stop offset="0.54" stopColor={COLORS.accent} stopOpacity={0.4} />
                <Stop offset="1" stopColor={COLORS.accent} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#launchHalo)" />
          </Svg>
        </Animated.View>

        <Animated.View style={{ position: "absolute", left: markLeft, top: markTop, transform: [{ translateY: markLift }] }}>
          <LaunchMark fill={tone} />
        </Animated.View>
      </View>

      {!hasError && !leaving && slow && (
        <View style={[styles.slowNote, { top: windowHeight / 2 + LAUNCH_MARK_HEIGHT / 2 + SLOW_NOTE_GAP }]} pointerEvents="none">
          <SoftGlow>
            <Text style={styles.slowText} maxFontSizeMultiplier={1.2}>Still connecting</Text>
          </SoftGlow>
        </View>
      )}

      {hasError && (
        <Animated.View style={[styles.cardHolder, { top: cardTop, opacity: cardFade }]}>
          <PopupCard>
            <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
              {isBanned ? "This account is suspended" : "Can't reach Tamiro"}
            </Text>
            {isBanned ? (
              <>
                {Boolean(error?.message) && <Text style={styles.body} maxFontSizeMultiplier={1.2} numberOfLines={4}>{error?.message}</Text>}
                <Text style={styles.body} maxFontSizeMultiplier={1.2}>{`If you think this is a mistake, email ${SUPPORT_EMAIL}`}</Text>
              </>
            ) : (
              <Text style={styles.body} maxFontSizeMultiplier={1.2}>Check your connection and try again</Text>
            )}

            <View style={styles.buttons}>
              {isBanned ? (
                <AppButton
                  label="Email support"
                  accessibilityHint="Opens your email app"
                  onPress={() => { Linking.openURL(SUPPORT_MAILTO).catch(() => {}); }}
                />
              ) : (
                onRetry && <AppButton label="Try again" onPress={onRetry} />
              )}
              {onSignOut && <AppButton label="Sign out" variant="quiet" onPress={onSignOut} style={styles.quietCentered} />}
            </View>
          </PopupCard>
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root:  { flex: 1, backgroundColor: AURORA_NIGHT[0] },
  shade: { backgroundColor: "rgba(4,6,12,0.28)" },
  halo:  { position: "absolute", width: HALO_SIZE, height: HALO_SIZE },

  slowNote: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  slowText: { color: COLORS.textSoft, fontSize: 13, fontFamily: FONTS.mono },

  cardHolder: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  title:      { color: COLORS.white, fontSize: 22, fontFamily: FONTS.black },
  body:       { color: COLORS.textSoft, fontSize: 15, lineHeight: 22, fontFamily: FONTS.regular },
  buttons:    { gap: 6, marginTop: 6 },
  quietCentered: { alignSelf: "center" },
});
