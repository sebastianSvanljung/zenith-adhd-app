import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, Animated, Easing } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { FONTS } from "../constants/fonts";
import { COLORS } from "../constants/colors";
import { getRankName } from "../utils/ranks";
import { CREDITS_ICON } from "../constants/currency";
import { useReducedMotion } from "../hooks/useReducedMotion";

const FILL_MS = 550;

export default function StatHUD({ user, accentColor = COLORS.accent }) {
  const reduceMotion = useReducedMotion();
  // Starts at 0 so the very first mount (app launch, tab switch) still has a
  // real value to animate from once `user` arrives — see the shown-value guard below.
  const fillAnimation = useRef(new Animated.Value(0)).current;
  // null until the HUD has shown a real value once — tracks the last percent actually
  // painted, so this survives `user` being null on the very first render or two
  // (before the context finishes loading) without mistaking that delay for a change.
  const shownPercent  = useRef(null);

  const level        = user?.level ?? 1;
  const xp           = user?.xp ?? 0;
  const credits      = user?.system_credits ?? 0;
  const streak       = user?.streak ?? 0;
  const streakShield = user?.streak_shield ?? false;
  const streakInGrace = user?.streak_in_grace ?? false;
  const role         = user?.role ?? "FREE";
  const nextLvlXP   = Math.max(1, Math.floor(100 * Math.pow(level, 1.6)));
  const percent     = Math.min((xp / nextLvlXP) * 100, 100);
  const rankName    = getRankName(level);

  // Fills toward the new percentage whenever XP actually changes (a session
  // completing, a correction from the 30s poll). Skips the very first run so
  // opening the Dashboard shows the bar already in place, not racing from 0 —
  // only a *change* in XP should ever play the animation.
  useEffect(() => {
    if (!user) return;
    if (shownPercent.current === null || shownPercent.current === percent) {
      shownPercent.current = percent;
      fillAnimation.setValue(percent);
      return;
    }
    shownPercent.current = percent;
    if (reduceMotion) { fillAnimation.setValue(percent); return; }
    Animated.timing(fillAnimation, {
      toValue:         percent,
      duration:        FILL_MS,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [percent]);

  if (!user) return null;

  const fillWidth = fillAnimation.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"] });

  const tierColor = role === "ELITE" ? "#fbbf24" : role === "PRO" ? accentColor : null;
  const tierNum   = role === "ELITE" ? 2 : role === "PRO" ? 1 : 0;
  const isElite   = role === "ELITE";

  return (
    <View style={[
      styles.container,
      isElite                   && { borderColor: "rgba(251,191,36,0.26)" },
      !isElite && tierNum === 1 && { borderColor: accentColor + "38" },
      !isElite && tierNum === 0 && { borderColor: accentColor + "22" },
    ]}>

      {/* ── Zone 1: Identity — rank name left, level right ── */}
      <View style={styles.identityRow}>
        <View style={styles.identityLeft}>
          <Text style={styles.rankName}>{rankName}</Text>
          {tierNum > 0 && (
            <View style={[
              styles.tierBadge,
              tierNum === 1
                ? { backgroundColor: accentColor + "14", borderColor: accentColor + "47" }
                : { backgroundColor: "rgba(251,191,36,0.10)", borderColor: "rgba(251,191,36,0.35)" },
            ]}>
              <Text style={[styles.tierBadgeText, { color: tierColor }]}>{role}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.levelTag, { color: accentColor }]}>LVL {level}</Text>
      </View>

      {/* ── Zone 2: Progress bar + symmetric XP stats ── */}
      {/* The end label says what the bar is filling toward, in the same row so the card
          gets no taller. It is read as "Next level", not as a second level. */}
      <View style={styles.xpRow}>
        <View style={styles.progressTrack}>
          <Animated.View style={{ height: "100%", width: fillWidth, borderRadius: 50 }}>
            <LinearGradient
              colors={[accentColor, "rgba(255,255,255,0.85)"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ flex: 1, borderRadius: 50 }}
            />
          </Animated.View>
        </View>
        <Text style={styles.nextLevel} accessibilityLabel={`Next level ${level + 1}`}>LVL {level + 1}</Text>
      </View>

      {/* ── Zone 3: Credits left · streak right ── */}
      <View style={styles.footer}>
        <View style={styles.creditsGroup} accessible accessibilityLabel={`${credits.toLocaleString()} Credits`}>
          <Text style={styles.creditsDiamond}>{CREDITS_ICON}</Text>
          <Text style={styles.creditsValue}>{credits.toLocaleString()}</Text>
        </View>

        {streak > 0 && (
          <View
            style={styles.streakGroup}
            accessible
            accessibilityLabel={`${streak} day streak${streakInGrace ? ", on hold" : ""}${streakShield ? ", shield active" : ""}`}
          >
            {/* A vector icon like the rest of the app (Shop, the streak notes). The
                container's label already says "on hold" out loud, so the icon is hidden. */}
            <Ionicons
              name={streakInGrace ? "hourglass-outline" : "flame"}
              size={17}
              color="#fb923c"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <Text style={[styles.streakCount, streakInGrace && { color: "#fb923c" }]}>{streak}</Text>
            {streakShield && (
              <Ionicons name="shield-checkmark" size={13} color="#3b82f6" style={styles.shieldIcon} />
            )}
          </View>
        )}
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "rgba(0,0,0,0.22)",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.08)",
    borderRadius:    16,
    padding:         16,
    gap:             10,
  },

  // ── Zone 1: Identity ──
  identityRow: {
    flexDirection:  "row",
    justifyContent: "space-between",
    alignItems:     "center",
  },
  identityLeft: {
    flexDirection: "row",
    alignItems:    "center",
    gap:           8,
  },
  rankName: {
    color:         "#ffffff",
    fontSize:      17,
    fontFamily:    FONTS.bold,
    letterSpacing: 0.2,
  },
  tierBadge: {
    borderWidth:       1,
    borderRadius:      3,
    paddingHorizontal: 6,
    paddingVertical:   2,
  },
  tierBadgeText: {
    fontFamily:    FONTS.monoBold,
    fontSize:      9,
    letterSpacing: 2,
  },
  levelTag: {
    fontFamily:    FONTS.bold,
    fontSize:      13,
    letterSpacing: 0.5,
  },

  // ── Zone 2: XP ──
  xpRow: {
    flexDirection: "row",
    alignItems:    "center",
    gap:           8,
  },
  nextLevel: {
    color:         "rgba(255,255,255,0.55)",
    fontSize:      10,
    fontFamily:    FONTS.monoBold,
    letterSpacing: 0.5,
  },
  progressTrack: {
    flex:            1,
    height:          6,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderRadius:    50,
    overflow:        "hidden",
  },

  // ── Zone 3: Footer ──
  footer: {
    flexDirection:  "row",
    justifyContent: "space-between",
    alignItems:     "center",
    paddingTop:     6,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.05)",
  },
  creditsGroup: {
    flexDirection: "row",
    alignItems:    "baseline",
    gap:           5,
  },
  creditsDiamond: {
    color:      "#fbbf24",
    fontSize:   14,
    lineHeight: 18,
  },
  creditsValue: {
    color:         "#fbbf24",
    fontSize:      20,
    fontFamily:    FONTS.bold,
    letterSpacing: -0.5,
    lineHeight:    22,
  },

  // ── Streak ──
  streakGroup: {
    flexDirection: "row",
    alignItems:    "center",
    gap:           4,
  },
  streakCount: {
    color:         "#fb923c",
    fontSize:      18,
    fontFamily:    FONTS.bold,
    letterSpacing: -0.5,
    lineHeight:    22,
  },
  shieldIcon: {
    marginLeft: 1,
  },
});
