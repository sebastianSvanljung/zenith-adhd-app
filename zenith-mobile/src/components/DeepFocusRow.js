import React, { useState } from "react";
import { View, Text, Switch, TouchableOpacity, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AuroraBands from "./AuroraBands";
import DeepFocusInfoModal from "./DeepFocusInfoModal";
import { describeSelection } from "../services/deepFocus";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";

const PROBLEMS = {
  refused:       { text: "Screen Time access wasn't allowed", action: "Try again" },
  removed:       { text: "Screen Time access is off",         action: "Allow again" },
  nothingChosen: { text: "Nothing chosen yet",                action: "Choose apps" },
};

const ROW_SKY = "#0a0f2c";
const LINK = "#a5ebe8";

const ROW_BANDS = [
  { id: "purple", color: "#574b90", x: 0.18, y: -0.05, width: 0.80, height: 1.6, tilt: -6,  peak: 0.9, driftMs: 11000 },
  { id: "green",  color: "#54ab9b", x: 0.62, y: 0.90,  width: 0.80, height: 1.7, tilt: -4,  peak: 0.9, driftMs: 7000 },
  { id: "blue",   color: "#5b9eb5", x: 0.88, y: 0.05,  width: 0.66, height: 1.8, tilt: -14, peak: 0.9, driftMs: 9000 },
];

// Dark where the words are, lighter towards the switch.
const SCRIM = /** @type {[string, string, string]} */ (["rgba(7,10,38,0.92)", "rgba(7,10,38,0.75)", "rgba(7,10,38,0.55)"]);

/** The top of the start form: the Deep Focus switch, lit by the aurora while on. */
export default function DeepFocusRow({ isOn, counts, problem, toggle, turnOn, changeApps, accentColor }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [showInfo, setShowInfo] = useState(false);
  const chosen = describeSelection(counts);

  const line = isOn
    ? { text: chosen, action: "Change", onPress: changeApps, label: `${chosen} chosen. Change apps` }
    : problem && {
        ...PROBLEMS[problem],
        onPress: turnOn,
        label: `${PROBLEMS[problem].text}. ${PROBLEMS[problem].action}`,
      };

  return (
    <View
      style={[styles.row, isOn && styles.rowOn]}
      onLayout={event => setSize(event.nativeEvent.layout)}
    >
      {isOn && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {size.width > 0 && <AuroraBands width={size.width} height={size.height} bands={ROW_BANDS} drifting />}
          <LinearGradient colors={SCRIM} locations={[0, 0.76, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </View>
      )}

      <View style={styles.main}>
        <View style={styles.words}>
          <View style={styles.titleLine}>
            <Text style={styles.title} maxFontSizeMultiplier={1.3}>Deep Focus Mode</Text>
            <TouchableOpacity
              onPress={() => { Haptics.selectionAsync(); setShowInfo(true); }}
              hitSlop={14}
              accessibilityRole="button"
              accessibilityLabel="About Deep Focus Mode"
            >
              <Ionicons name="information-circle-outline" size={18} color={COLORS.textSoft} />
            </TouchableOpacity>
          </View>
          {line ? (
            <TouchableOpacity onPress={line.onPress} hitSlop={12} accessibilityRole="button" accessibilityLabel={line.label}>
              <Text style={styles.detail}>
                {line.text} · <Text style={styles.action}>{line.action}</Text>
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <Switch
          value={isOn}
          onValueChange={nextOn => { Haptics.selectionAsync(); toggle(nextOn); }}
          trackColor={{ false: "rgba(255,255,255,0.24)", true: accentColor }}
          accessibilityLabel="Deep Focus Mode"
          accessibilityHint="Closes your chosen apps during a session"
        />
      </View>

      <DeepFocusInfoModal visible={showInfo} onClose={() => setShowInfo(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row:       { overflow: "hidden", borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.12)" },
  rowOn:     { backgroundColor: ROW_SKY },
  main:      { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 12 },
  words:     { flex: 1, gap: 4 },
  titleLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  title:     { color: COLORS.white, fontSize: 15, fontFamily: FONTS.bold },
  detail:    { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.regular },
  action:    { color: LINK, fontFamily: FONTS.bold },
});
