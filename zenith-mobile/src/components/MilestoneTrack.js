import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import SectionCard from "./SectionCard";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";

const hours = minutes => `${Math.floor(minutes / 60)}h`;

// Rounded up, so it never says "0h to go" while a milestone is still ahead.
const hoursLeft = minutes => `${Math.ceil(minutes / 60)}h`;

/**
 * The lifetime focus milestones as stops on one line.
 * @param {{
 *   thresholds: Record<string, unknown>,
 *   claimed: { minutes: number }[],
 *   totalFocusMinutes: number,
 *   accentColor: string,
 * }} props
 */
export default function MilestoneTrack({ thresholds, claimed, totalFocusMinutes, accentColor }) {
  const claimedMinutes = new Set(claimed.map(milestone => milestone.minutes));
  const stops = Object.keys(thresholds).map(Number).sort((first, second) => first - second);
  const next = stops.find(stop => totalFocusMinutes < stop && !claimedMinutes.has(stop));

  return (
    <SectionCard title="Focus milestones" detail="all time">
      <View style={styles.track}>
        {stops.map((stop, index) => {
          const previous = index === 0 ? 0 : stops[index - 1];
          const earned = claimedMinutes.has(stop) || totalFocusMinutes >= stop;
          const reached = earned ? 1 : Math.max(0, (totalFocusMinutes - previous) / (stop - previous));

          return (
            <View
              key={stop}
              style={styles.leg}
              accessible
              accessibilityLabel={`${hours(stop)} milestone, ${earned ? "earned" : "not yet earned"}`}
            >
              <View style={styles.line}>
                <View style={[styles.lineFill, { backgroundColor: accentColor, width: `${reached * 100}%` }]} />
              </View>
              <View style={styles.stop}>
                <View style={[styles.dot, earned && { backgroundColor: accentColor, borderColor: accentColor }]}>
                  {earned ? <Ionicons name="checkmark" size={14} color={COLORS.onAccent} /> : null}
                </View>
                <Text style={[styles.stopLabel, earned && styles.stopLabelEarned]} maxFontSizeMultiplier={1.2}>
                  {hours(stop)}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      <Text style={styles.sentence}>
        {hours(totalFocusMinutes)} focused.{" "}
        {next ? `${hoursLeft(next - totalFocusMinutes)} to go until ${hours(next)}.` : "All milestones earned."}
      </Text>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  track:    { flexDirection: "row", gap: 4 },
  leg:      { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 4 },
  line:     { flex: 1, height: 4, marginTop: 10, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.14)", overflow: "hidden" },
  lineFill: { height: "100%" },
  stop:     { alignItems: "center", gap: 6, minWidth: 34 },
  dot: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "rgba(255,255,255,0.35)",
    alignItems: "center", justifyContent: "center",
  },
  stopLabel:       { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.semiBold },
  stopLabelEarned: { color: COLORS.white },
  sentence:        { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular },
});
