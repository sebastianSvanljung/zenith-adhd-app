import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { FONTS } from "../constants/fonts";
import { deviceLocalDate, weekdayLetter } from "../utils/localDay";

// `today` is the player's own date from the server (see utils/localDay.js). It is
// compared as plain calendar dates, never through a UTC timestamp, so the ring lands
// on the right dot at every hour of the day.
export default function StreakStrip({ last7Days = [], today = null }) {
  const { accentColor } = useTheme();
  const todayDate = today ?? deviceLocalDate();

  if (last7Days.length === 0) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>LAST 7 DAYS</Text>
      <View style={styles.row}>
        {last7Days.map(dayEntry => {
          const dayLetter = weekdayLetter(dayEntry.day);
          const isToday   = dayEntry.day.slice(0, 10) === todayDate;
          return (
            <View key={dayEntry.day} style={styles.dayColumn}>
              <View
                style={[
                  styles.dot,
                  dayEntry.completed
                    ? { backgroundColor: accentColor, borderColor: accentColor }
                    : styles.dotMissed,
                  isToday && styles.dotToday,
                ]}
              />
              <Text style={[styles.dayLabel, isToday && { color: accentColor }]}>
                {dayLetter}
              </Text>
            </View>
          );
        })}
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
  eyebrow: {
    color:         "rgba(255,255,255,0.55)",
    fontSize: 11,
    fontFamily:    FONTS.bold,
    letterSpacing: 2.5,
  },
  row: {
    flexDirection:  "row",
    justifyContent: "space-between",
  },
  dayColumn: {
    alignItems: "center",
    gap:        6,
  },
  dot: {
    width:        16,
    height:       16,
    borderRadius: 8,
    borderWidth:  1.5,
    // A missed day is only this ring, so it has to stay visible on a bright sky.
    borderColor:  "rgba(255,255,255,0.3)",
  },
  dotMissed: {
    backgroundColor: "transparent",
  },
  dotToday: {
    borderColor: "#f8fafc",
  },
  dayLabel: {
    color:      "rgba(255,255,255,0.6)",
    fontSize: 11,
    fontFamily: FONTS.semiBold,
  },
});
