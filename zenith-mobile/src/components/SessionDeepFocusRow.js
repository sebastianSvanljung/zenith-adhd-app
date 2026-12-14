import React, { useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { requestPermission, chooseApps } from "../services/deepFocus";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SESSION_PANEL, SESSION_TEXT, SESSION_TEXT_SOFT } from "../constants/sessionLook";

/** The Deep Focus line of a running session, with the one thing that can be done about it. */
export default function SessionDeepFocusRow({ row, onTurnOn, onTurnOff }) {
  const [confirming, setConfirming] = useState(false);
  // Apple's screens take a while, and a second tap must not open them twice.
  const waiting = useRef(false);

  const runAction = async () => {
    if (waiting.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (row.action === "Turn off") {
      setConfirming(true);
      return;
    }
    waiting.current = true;
    try {
      if (row.state === "noAccess") await requestPermission();
      if (row.state === "nothingChosen") await chooseApps();
      onTurnOn();
    } catch (appleError) {
      console.warn("[SessionDeepFocusRow]", appleError?.message);
    } finally {
      waiting.current = false;
    }
  };

  const openApps = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setConfirming(false);
    onTurnOff();
  };

  if (confirming && row.action === "Turn off") {
    return (
      <View style={[styles.panel, styles.confirm]}>
        <Text style={styles.text}>Open your apps for this session?</Text>
        <View style={styles.choices}>
          <TouchableOpacity style={styles.button} onPress={openApps} accessibilityRole="button">
            <Text style={styles.buttonText}>Open them</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={() => setConfirming(false)} accessibilityRole="button">
            <Text style={styles.buttonText}>Keep closed</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      <View style={styles.label}>
        <Text style={styles.name}>Deep Focus</Text>
        <Text style={styles.text}>{row.text}</Text>
      </View>
      {row.action && (
        <TouchableOpacity style={styles.button} onPress={runAction} accessibilityRole="button">
          <Text style={styles.buttonText}>{row.action}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexDirection:   "row",
    alignItems:      "center",
    gap:             12,
    minHeight:       60,
    paddingVertical: 8,
    paddingLeft:     16,
    paddingRight:    8,
    borderRadius:    14,
    backgroundColor: SESSION_PANEL,
  },
  confirm: { flexDirection: "column", alignItems: "stretch", paddingRight: 16 },
  label:   { flex: 1, gap: 2 },
  name:    { fontFamily: FONTS.bold, fontSize: 15, color: SESSION_TEXT },
  text:    { fontFamily: FONTS.semiBold, fontSize: 13, lineHeight: 17, color: SESSION_TEXT_SOFT },
  choices: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  button:  { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  buttonText: { fontFamily: FONTS.bold, fontSize: 15, color: COLORS.deepFocusLink },
});
