import React, { useEffect, useRef, useState } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { COLORS, WINDOW_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { CREDITS_ICON } from "../constants/currency";
import { useShareWordmark } from "../hooks/useShareWordmark";

// Same two moves PrestigeCinematic.js already uses for its reward rows and
// credit number — reused here rather than invented fresh, so every "you earned
// something" celebration in the app lands the same way.
const ROW_FADE_MS    = 260;
const CREDIT_COUNT_MS = 650;

// A reward line fading in on its own delay, so the two rows land one after
// another instead of both at once.
function FadeRow({ delay, style, children }) {
  const reduceMotion = useReducedMotion();
  const rowOpacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(rowOpacity, { toValue: 1, duration: ROW_FADE_MS, delay, useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={[style, { opacity: rowOpacity }]}>{children}</Animated.View>;
}

// The credit reward counting up instead of just appearing, with a light punch
// and haptic once it lands.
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
    <Animated.Text style={[styles.rewardValue, { color, transform: [{ scale: punch }] }]}>
      +{shown} {CREDITS_ICON}
    </Animated.Text>
  );
}

export default function LeaderboardWinCinematic({ credits, activeDays, onDismiss }) {
  const reduceMotion = useReducedMotion();
  const { accentColor } = useTheme() || {};
  const opacity  = useRef(new Animated.Value(0)).current;
  const scale    = useRef(new Animated.Value(0.8)).current;
  const shareRef = useRef(null);
  const { wordmarkVisible, shareWithWordmark } = useShareWordmark();
  const color    = accentColor || COLORS.accent;

  const handleShare = () => shareWithWordmark(shareRef, "Share your win");

  useEffect(() => {
    if (credits == null) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Reduce Motion: drop the zoom, keep the fade. setValue rather than a
    // conditional initial value, because the OS read resolves after the ref exists.
    if (reduceMotion) scale.setValue(1);

    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      ...(reduceMotion ? [] : [Animated.spring(scale, { toValue: 1, tension: 50, friction: 8, useNativeDriver: true })]),
    ]).start();
  }, [credits]);

  if (credits == null) return null;

  return (
    <Modal transparent animationType="none" visible={credits != null}>
      <Animated.View style={[styles.overlay, { opacity }]}>
        <Animated.View style={[styles.card, { borderColor: color + "88", transform: [{ scale }] }]}>
          {/* Aurora gradient instead of a flat accent wash — ties the win card to the
              same violet-magenta twilight SolarBackdrop.js uses for evening skies,
              rather than a generic theme-colored glow. Covers the whole card,
              action row included, so there's no seam between a "celebration" area
              and a flat "chrome" area. shareRef still only wraps shareableContent,
              so SHARE/CONTINUE stay out of the shared screenshot — that's a capture
              boundary, not a reason for them to sit on a different background. */}
          <LinearGradient
            colors={["#1f0f35cc", "#2d1a4abb", "#b454c466"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.glow}
          />

          <View ref={shareRef} collapsable={false} style={styles.shareableContent}>
            <Text style={styles.eyebrow}>WEEKLY LEADERBOARD</Text>

            <Text style={[styles.rankLabel, { color }]}>#1</Text>

            <Text style={[styles.title, { color }]}>
              TOP OF YOUR CIRCLE
            </Text>

            <View style={styles.divider} />

            <FadeRow delay={500} style={styles.rewardRow}>
              <Text style={styles.rewardLabel}>Active Days</Text>
              <Text style={[styles.rewardValue, { color }]}>{activeDays}/7</Text>
            </FadeRow>
            <FadeRow delay={650} style={[styles.rewardRow, { justifyContent: "flex-end" }]}>
              <CreditCount target={credits} color={color} delay={700} />
            </FadeRow>

            <Text style={[styles.wordmark, { opacity: wordmarkVisible ? 1 : 0 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">TAMIRO</Text>
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity style={[styles.shareBtn, { borderColor: color }]} onPress={handleShare}>
              <Text style={[styles.shareText, { color }]}>SHARE</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.dismissBtn, { borderColor: color }]} onPress={onDismiss}>
              <Text style={[styles.dismissText, { color }]}>CONTINUE</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: COLORS.bg + "eb",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    gap: 12,
    overflow: "hidden",
  },
  // `card`'s own backgroundColor is just a fallback behind the gradient's
  // rounded corners during the mount animation; the gradient below is what
  // actually paints the card now. absoluteFill + card's own padding means
  // this sits flush behind shareableContent and actionRow alike.
  glow: { ...StyleSheet.absoluteFill, borderRadius: 16 },
  // Captured for sharing — buttons live outside this in `actionRow` so a
  // shared image never includes "SHARE"/"CONTINUE" chrome. No background of
  // its own: the gradient behind it is what shows, live and in the capture.
  shareableContent: {
    width: "100%",
    alignItems: "center",
    gap: 12,
  },
  // Secondary text on this card uses a violet tint instead of COLORS.textMuted's
  // plain gray — against the aurora gradient, flat gray read as disconnected
  // rather than quiet. WINDOW_COLORS.hyperfocus is the app's existing purple
  // token (the 10pm-midnight window), reused here rather than inventing a new one.
  eyebrow: { color: WINDOW_COLORS.hyperfocus + "aa", fontSize: 11, letterSpacing: 3, fontFamily: FONTS.bold },
  rankLabel: { fontSize: 56, fontFamily: FONTS.bold, letterSpacing: 4 },
  title: { fontSize: 16, fontFamily: FONTS.bold, letterSpacing: 3 },
  divider: { width: "60%", height: 1, backgroundColor: COLORS.border, marginVertical: 4 },
  rewardRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    paddingHorizontal: 8,
  },
  rewardLabel: { color: WINDOW_COLORS.hyperfocus + "aa", fontSize: 13 },
  rewardValue: { fontSize: 13, fontFamily: FONTS.bold },
  wordmark: {
    color: WINDOW_COLORS.hyperfocus + "66",
    fontSize: 11,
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
