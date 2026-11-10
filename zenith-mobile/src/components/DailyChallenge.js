import React, { useState, useCallback } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { FONTS } from "../constants/fonts";
import { CREDITS_ICON } from "../constants/currency";
import { deviceLocalDate, challengeIndexFor } from "../utils/localDay";

// metric drives which stat is used for progress:
//   sessions → sessions_today (count of completed sessions, >=15min each)
//   minutes  → minutes_today  (total minutes logged today)
//   skills   → skills_today   (distinct skills trained today, >=15min sessions)
//
// Text/target/metric mirror backend/lib/dailyChallenge.js — keep both in sync if the
// list ever changes. The credit reward is NOT duplicated here: it comes from the
// server as the rewardCredits prop (user.daily_challenge_reward), so the amount is
// never hand-kept in sync in two places on top of the text.
const CHALLENGES = [
  { text: "Complete 2 sessions today",  target: 2,   metric: "sessions" },
  { text: "Complete 3 sessions today",  target: 3,   metric: "sessions" },
  { text: "Complete 4 sessions today",  target: 4,   metric: "sessions" },
  { text: "Log 15 minutes of focus",    target: 15,  metric: "minutes"  },
  { text: "Log 30 minutes of focus",    target: 30,  metric: "minutes"  },
  { text: "Log 45 minutes of focus",    target: 45,  metric: "minutes"  },
  { text: "Log 60 minutes of focus",    target: 60,  metric: "minutes"  },
  { text: "Log 90 minutes of focus",    target: 90,  metric: "minutes"  },
  { text: "Log 120 minutes of focus",   target: 120, metric: "minutes"  },
  { text: "Train 2 different skills",   target: 2,   metric: "skills"   },
  { text: "Train 3 different skills",   target: 3,   metric: "skills"   },
  { text: "Train 4 different skills",   target: 4,   metric: "skills"   },
];

// The server picks today's challenge for the player's own date and sends its index, so
// the app and the claim check can never pick different ones. When a server doesn't send
// it, the app works it out from the player's date the same way (utils/localDay.js).
function getTodayChallenge(challengeIndex, today) {
  const index = challengeIndex ?? challengeIndexFor(today ?? deviceLocalDate(), CHALLENGES.length);
  return CHALLENGES[index % CHALLENGES.length];
}

export default function DailyChallenge({
  sessionsToday = 0, minutesToday = 0, skillsToday = 0, claimedToday, onClaim,
  challengeIndex = null, today = null, rewardCredits = null,
}) {
  const { accentColor } = useTheme();
  const [claiming,      setClaiming]      = useState(false);
  const [localClaimed,  setLocalClaimed]  = useState(false);
  const challenge = getTodayChallenge(challengeIndex, today);

  const claimed = claimedToday || localClaimed;

  const raw = challenge.metric === "minutes"  ? minutesToday
            : challenge.metric === "skills"   ? skillsToday
            : sessionsToday;
  const progress = Math.min(raw, challenge.target);
  const complete = progress >= challenge.target;
  const pct      = Math.min((progress / challenge.target) * 100, 100);

  const handleClaim = useCallback(async () => {
    if (claiming || claimed || !complete) return;
    setClaiming(true);
    try {
      await onClaim();
      setLocalClaimed(true);
    } catch {
      setLocalClaimed(true);
    } finally {
      setClaiming(false);
    }
  }, [claiming, claimed, complete, onClaim]);

  return (
    <View style={[styles.card, claimed && styles.cardDone]}>

      <View style={styles.header}>
        <Text style={styles.eyebrow}>DAILY CHALLENGE</Text>
        {claimed
          ? <Text style={styles.doneBadge}>✓ CLAIMED</Text>
          : rewardCredits != null && (
              <Text style={styles.reward} accessibilityLabel={`${rewardCredits} Credits`}>{CREDITS_ICON} +{rewardCredits}</Text>
            )
        }
      </View>

      <Text style={styles.challengeText}>{challenge.text}</Text>

      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: claimed ? "#34d399" : accentColor }]} />
      </View>

      <View style={styles.footer}>
        <Text style={styles.progressTxt}>
          <Text style={[styles.progressVal, { color: accentColor }]}>{progress}</Text>
          <Text style={styles.progressOf}> / {challenge.target}</Text>
        </Text>

        {complete && !claimed && (
          <TouchableOpacity
            style={[styles.claimBtn, { backgroundColor: accentColor }]}
            onPress={handleClaim}
            disabled={claiming}
            accessibilityRole="button"
            accessibilityLabel="Claim daily challenge reward"
          >
            {claiming
              ? <ActivityIndicator size="small" color="#030712" />
              : <Text style={styles.claimTxt}>CLAIM {CREDITS_ICON} +{rewardCredits ?? "…"}</Text>
            }
          </TouchableOpacity>
        )}
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "rgba(0,0,0,0.18)",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.07)",
    borderRadius:    12,
    padding:         14,
    gap:             10,
  },
  cardDone: {
    borderColor:     "rgba(52,211,153,0.25)",
    backgroundColor: "rgba(52,211,153,0.04)",
  },

  header: {
    flexDirection:  "row",
    justifyContent: "space-between",
    alignItems:     "center",
  },
  eyebrow: {
    color:         "rgba(255,255,255,0.55)",
    fontSize: 11,
    fontFamily:    FONTS.bold,
    letterSpacing: 2.5,
  },
  doneBadge: {
    color:         "#34d399",
    fontSize:      10,
    fontFamily:    FONTS.bold,
    letterSpacing: 1,
  },
  reward: {
    color:      "#fbbf24",
    fontSize:   15,
    fontFamily: FONTS.bold,
  },

  challengeText: {
    color:      "#f8fafc",
    fontSize:   14,
    fontFamily: FONTS.semiBold,
    lineHeight: 20,
  },

  barTrack: {
    height:          4,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius:    2,
    overflow:        "hidden",
  },
  barFill: {
    height:          "100%",
    backgroundColor: "#22d3ee",
    borderRadius:    2,
  },

  footer: {
    flexDirection:  "row",
    justifyContent: "space-between",
    alignItems:     "center",
  },
  progressTxt: { flexDirection: "row" },
  progressVal: {
    color:      "#22d3ee",
    fontSize:   14,
    fontFamily: FONTS.bold,
  },
  progressOf: {
    color:      "rgba(255,255,255,0.55)",
    fontSize:   14,
    fontFamily: FONTS.regular,
  },

  claimBtn: {
    backgroundColor:   "#22d3ee",
    borderRadius:      6,
    paddingHorizontal: 12,
    paddingVertical:   6,
  },
  claimTxt: {
    color:         "#030712",
    fontSize: 11,
    fontFamily:    FONTS.bold,
    letterSpacing: 1,
  },
});
