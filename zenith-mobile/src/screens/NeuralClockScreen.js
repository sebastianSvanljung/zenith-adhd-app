import React from "react";
import { View, Text, ScrollView, SafeAreaView, StyleSheet } from "react-native";
import ScreenHeader from "../components/ScreenHeader";
import SectionCard from "../components/SectionCard";
import { DialArt } from "../components/TourArt";
import { useTheme } from "../context/ThemeContext";
import { useNow } from "../hooks/useNow";
import { NEURAL_CLOCK_ROWS, clockRowAt } from "../constants/neural";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SPACING, SURFACE } from "../constants/layout";

export default function NeuralClockScreen({ navigation }) {
  const { accentColor } = useTheme();
  const now = useNow();
  const current = clockRowAt(now.getHours());
  const time = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const status = current ? `${current.name} right now · ${current.effect}` : "Standard rewards right now";

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Neural Clock" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        <SectionCard>
          <View style={styles.dialArea} accessible accessibilityLabel={`A 24 hour dial. It is ${time}. ${status}.`}>
            <Text style={[styles.hour, styles.hourTop]} maxFontSizeMultiplier={1.2}>12AM</Text>
            <View style={styles.dialRow}>
              <Text style={styles.hour} maxFontSizeMultiplier={1.2}>6PM</Text>
              <DialArt accent={accentColor} hour={now.getHours() + now.getMinutes() / 60} size={210} />
              <Text style={styles.hour} maxFontSizeMultiplier={1.2}>6AM</Text>
            </View>
            <Text style={styles.hour} maxFontSizeMultiplier={1.2}>12PM</Text>
          </View>
          <Text style={styles.time}>{time}</Text>
          <View style={[styles.status, current && { borderColor: current.color }]}>
            {current && <View style={[styles.statusDot, { backgroundColor: current.color }]} />}
            <Text style={styles.statusText}>{status}</Text>
          </View>
        </SectionCard>

        {NEURAL_CLOCK_ROWS.map(row => (
          <View key={row.name} style={styles.window} accessible accessibilityLabel={`${row.time}, ${row.name}, ${row.effect}`}>
            <View style={[styles.windowBar, { backgroundColor: row.color }]} />
            <View style={styles.windowWords}>
              <Text style={styles.windowName}>{row.name}</Text>
              <Text style={styles.windowTime}>{row.time}</Text>
            </View>
            <Text style={styles.windowEffect}>{row.effect}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, paddingBottom: 40, gap: 12 },

  dialArea: { alignItems: "center", gap: 4 },
  dialRow:  { flexDirection: "row", alignItems: "center", gap: 6 },
  hour:     { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.monoBold, width: 34, textAlign: "center" },
  hourTop:  { marginTop: 2 },
  time:     { color: COLORS.white, fontSize: 30, fontFamily: FONTS.monoBold, textAlign: "center" },
  status: {
    alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", borderRadius: 99, paddingHorizontal: 14, paddingVertical: 8,
  },
  statusDot:  { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: COLORS.white, fontSize: 13, fontFamily: FONTS.bold, flexShrink: 1 },

  window:       { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 12, backgroundColor: SURFACE.ceremony },
  windowBar:    { width: 5, height: 36, borderRadius: 3 },
  windowWords:  { flex: 1, gap: 2 },
  windowName:   { color: COLORS.white, fontSize: 15, fontFamily: FONTS.bold },
  windowTime:   { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.monoBold },
  windowEffect: { color: COLORS.white, fontSize: 14, fontFamily: FONTS.bold },
});
