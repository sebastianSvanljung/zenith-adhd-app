import React, { useEffect, useRef, useState } from "react";
import { View, Image, Text, TouchableOpacity, Animated, StyleSheet } from "react-native";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { useReducedMotion } from "../hooks/useReducedMotion";

// How long loading can take before we admit it's slow. Long enough that a normal
// launch never sees the message, short enough that nobody stares at a pulsing dot
// wondering whether the app has hung.
const SLOW_AFTER_MS = 8000;

// The launch and sign-in screen. Three states: loading (the default), slow
// (still loading after a while, with a line saying so), and error — when the
// person's data couldn't be loaded, which shows why and a way forward instead of
// letting the app open on an empty Dashboard.
//
// error: { kind: "failed" | "banned", message?: string } — "failed" is retryable
// (offline, server trouble); "banned" is a suspended account, which only offers
// signing out.
/** @param {{ error?: { kind: "failed" | "banned", message?: string } | null, onRetry?: () => void, onSignOut?: () => void }} props */
export default function LoadingScreen({ error = null, onRetry, onSignOut }) {
  const pulse = useRef(new Animated.Value(0.4)).current;
  const reduceMotion = useReducedMotion();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    // Reduce Motion: hold the dot at a fixed, visible opacity instead of pulsing.
    // useReducedMotion() resolves asynchronously, so the loop may already be
    // running by the time this fires — the cleanup below is what stops it.
    if (reduceMotion) {
      pulse.stopAnimation();
      pulse.setValue(0.7);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1,   duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion]);

  useEffect(() => {
    if (error) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [error]);

  const isBanned = error?.kind === "banned";

  return (
    <View style={styles.root}>
      <Image source={require("../../assets/tamiro-icon-1024.png")} style={styles.logo} resizeMode="contain" />
      <Text style={styles.wordmark}>TAMIRO</Text>

      {!error && <Animated.View style={[styles.dot, { opacity: pulse }]} />}
      {!error && slow && <Text style={styles.note}>Still connecting…</Text>}

      {error && (
        <View style={styles.errorBlock}>
          <Text style={styles.errorTitle}>{isBanned ? "This account is suspended" : "Can't reach Tamiro"}</Text>
          <Text style={styles.errorDetail}>
            {isBanned
              ? (error.message || "If you think this is a mistake, email contact@tamiroapp.org.")
              : "Check your connection and try again."}
          </Text>

          {!isBanned && onRetry && (
            <TouchableOpacity style={styles.primaryBtn} onPress={onRetry} accessibilityRole="button" accessibilityLabel="Try again">
              <Text style={styles.primaryText}>Try again</Text>
            </TouchableOpacity>
          )}
          {onSignOut && (
            <TouchableOpacity style={styles.secondaryBtn} onPress={onSignOut} accessibilityRole="button" accessibilityLabel="Sign out">
              <Text style={styles.secondaryText}>Sign out</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#130a30",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  logo: {
    width: 72,
    height: 72,
  },
  wordmark: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 22,
    fontFamily: FONTS.bold,
    letterSpacing: 6,
    alignSelf: "stretch",
    textAlign: "center",
    paddingLeft: 18,
    paddingRight: 12,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  note: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONTS.mono,
  },

  errorBlock: {
    alignItems: "center",
    gap: 10,
    marginTop: 8,
    paddingHorizontal: 32,
  },
  errorTitle: { color: COLORS.text, fontSize: 16, fontFamily: FONTS.bold, textAlign: "center" },
  errorDetail: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, textAlign: "center", lineHeight: 19 },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 36,
  },
  primaryText: { color: "#030712", fontSize: 13, fontFamily: FONTS.black, letterSpacing: 1, textTransform: "uppercase" },
  secondaryBtn: { paddingVertical: 10, paddingHorizontal: 20 },
  secondaryText: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.semiBold },
});
