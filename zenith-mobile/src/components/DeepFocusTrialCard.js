import React, { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import AppButton from "./AppButton";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";
import {
  isDeepFocusAvailable, getPermissionStatus, requestPermission, chooseApps, getSelectionCounts,
  blockChosenApps, pauseBlocking, unblockApps, isBlocking, describeSelection, getMonitorLog,
} from "../services/deepFocus";

const TRIAL_BLOCK_MS = 5 * 60 * 1000;
const TRIAL_PAUSE_MS = 3 * 60 * 1000;
const TRIAL_AFTER_PAUSE_MS = 3 * 60 * 1000;

// Temporary: proves blocking works on a real phone. Delete before Deep Focus is merged.
export default function DeepFocusTrialCard() {
  const [lastResult, setLastResult] = useState("");
  const [, setRefreshCount] = useState(0);

  if (!isDeepFocusAvailable()) return null;

  // Setting the result also redraws the card, which re-reads the status lines.
  const run = async (label, action) => {
    try {
      const result = await action();
      setLastResult(`${label}: ${JSON.stringify(result) ?? "done"}`);
    } catch (actionError) {
      setLastResult(`${label} failed: ${actionError?.message}`);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Deep Focus trial</Text>
      <Text style={styles.line}>Permission: {getPermissionStatus()}</Text>
      <Text style={styles.line}>Chosen: {describeSelection(getSelectionCounts())}</Text>
      <Text style={styles.line}>Blocking now: {isBlocking() ? "yes" : "no"}</Text>
      {lastResult !== "" && <Text style={styles.line}>{lastResult}</Text>}

      <AppButton label="1. Ask permission" variant="quiet" onPress={() => run("Permission", requestPermission)} />
      <AppButton label="2. Choose apps" variant="quiet" onPress={() => run("Picker", chooseApps)} />
      <AppButton label="3. Block for 5 minutes" variant="quiet" onPress={() => run("Block", () => blockChosenApps(Date.now() + TRIAL_BLOCK_MS))} />
      <AppButton
        label="Pause for 3 minutes"
        variant="quiet"
        onPress={() => run("Pause", () => pauseBlocking(Date.now() + TRIAL_PAUSE_MS, Date.now() + TRIAL_PAUSE_MS + TRIAL_AFTER_PAUSE_MS))}
      />
      <AppButton label="4. Unblock" variant="quiet" onPress={() => run("Unblock", unblockApps)} />
      <AppButton label="Refresh log" variant="quiet" onPress={() => setRefreshCount(count => count + 1)} />

      {getMonitorLog().map(entry => (
        <Text key={`${entry.at}-${entry.event}`} style={styles.line}>
          {new Date(entry.at).toLocaleTimeString()}  {entry.event}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: SURFACE.readable,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.large,
    padding:         18,
    gap:             8,
  },
  title: { color: COLORS.text, fontSize: 13, fontFamily: FONTS.bold },
  line:  { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.regular },
});
