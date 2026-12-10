import React from "react";
import { SafeAreaView, StyleSheet, View } from "react-native";
import SolarBackdrop from "../components/SolarBackdrop";
import RewardCeremony from "../components/RewardCeremony";
import RewardWash from "../components/RewardWash";
import { SKILL_COLORS } from "../constants/colors";
import { weightTierFor } from "../constants/rewardCeremony";
import { SESSION_DIM } from "../constants/sessionLook";

// Development only: the finished-session screen with made-up rewards, so it can be
// looked at without waiting for a session. Nothing is collected from the server.
const CONTRACT = { id: 0, title: "Debug session", skill_name: "Nutrition", duration_minutes: 25, neural_mult: 1 };

const PLAIN_RESULT = {
  reward: 240,
  credits_earned: 25,
  credited_minutes: 25,
  neural_mult: 1,
  skill_progress: { level_before: 3, level_after: 3, fraction_before: 0.2, fraction_after: 0.55 },
};

const FULL_RESULT = {
  ...PLAIN_RESULT,
  reward: 637,
  neural_mult: 1.25,
  streak_bonus: 50,
  comeback_bonus: 50,
  user: { streak: 1 },
  skill_progress: { level_before: 1, level_after: 2, fraction_before: 0.7, fraction_after: 0.55 },
  drop: { rarity: "Rare", credits_earned: 150 },
  achievements_unlocked: [
    { key: "peak_10", title: "Dawn Raider", category: "Rhythm", lootRarity: "Uncommon" },
    { key: "hyper_10", title: "After Dark", category: "Rhythm", lootRarity: "Uncommon" },
    { key: "sessions_50", title: "Locked In", category: "Sessions", lootRarity: "Rare" },
  ],
};

export default function RewardDebugScreen({ navigation, route }) {
  const result = route.params?.everything ? FULL_RESULT : PLAIN_RESULT;
  const skillColor = SKILL_COLORS[CONTRACT.skill_name.toUpperCase()];

  return (
    <SolarBackdrop>
      <View pointerEvents="none" style={styles.dim} />
      <SafeAreaView style={styles.root}>
        <RewardWash color={skillColor} peak={weightTierFor(CONTRACT.duration_minutes).washPeak} />
        <RewardCeremony
          contract={CONTRACT}
          skillColor={skillColor}
          onComplete={() => Promise.resolve(result)}
          onFinished={() => navigation.goBack()}
        />
      </SafeAreaView>
    </SolarBackdrop>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  dim:  { ...StyleSheet.absoluteFill, backgroundColor: SESSION_DIM },
});
