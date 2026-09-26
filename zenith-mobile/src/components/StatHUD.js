import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { FONTS } from "../constants/fonts";
import { getRankName } from "../utils/ranks";
import { CREDITS_ICON } from "../constants/currency";

export default function StatHUD({ user, accentColor = "#22d3ee" }) {
  if (!user) return null;

  const level        = user.level ?? 1;
  const xp           = user.xp ?? 0;
  const credits      = user.system_credits ?? 0;
  const streak       = user.streak ?? 0;
  const streakShield = user.streak_shield ?? false;
  const streakInGrace = user.streak_in_grace ?? false;
  const role         = user.role ?? "FREE";
  const nextLvlXP   = Math.max(1, Math.floor(100 * Math.pow(level, 1.6)));
  const pct         = Math.min((xp / nextLvlXP) * 100, 100);
  const rankName    = getRankName(level);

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
                ? { backgroundColor: "rgba(34,211,238,0.08)", borderColor: "rgba(34,211,238,0.28)" }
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
          <LinearGradient
            colors={[accentColor, "rgba(255,255,255,0.85)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ height: "100%", width: `${pct}%`, borderRadius: 50 }}
          />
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
