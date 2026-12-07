import React from "react";
import { View, Text, StyleSheet } from "react-native";
import SectionCard from "./SectionCard";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { activityWeeks, monthLabels } from "../utils/activityGrid";
import { formatDuration } from "../utils/formatDuration";

const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

// More focus, stronger colour, capped so a full month doesn't turn into a solid block.
function fillFor(minutes, accentColor) {
  const strength = Math.min(0.75, 0.28 + minutes / 180);
  return accentColor + Math.round(strength * 255).toString(16).padStart(2, "0");
}

function Cell({ cell, accentColor, style }) {
  return (
    <View
      style={[
        styles.cell,
        style,
        (cell.kind === "day" || cell.kind === "today") && (
          cell.minutes > 0 ? { backgroundColor: fillFor(cell.minutes, accentColor) } : styles.cellEmpty
        ),
        cell.kind === "today" && styles.cellToday,
        cell.kind === "future" && styles.cellFuture,
      ]}
    />
  );
}

// PRO's month: rows are weeks, columns are weekdays.
function MonthCalendar({ weeks, accentColor }) {
  return (
    <View style={styles.calendar}>
      <View style={styles.calendarRow}>
        {WEEKDAY_LETTERS.map((letter, index) => (
          <Text key={index} style={[styles.axisText, styles.calendarLetter]} maxFontSizeMultiplier={1}>{letter}</Text>
        ))}
      </View>
      {weeks.map((week, weekIndex) => (
        <View key={weekIndex} style={styles.calendarRow}>
          {week.map((cell, dayIndex) => (
            <Cell key={dayIndex} cell={cell} accentColor={accentColor} style={styles.calendarCell} />
          ))}
        </View>
      ))}
    </View>
  );
}

// ELITE's quarter: columns are weeks, rows are weekdays. Columns share the card's width.
function QuarterGrid({ weeks, accentColor }) {
  const labels = monthLabels(weeks);
  return (
    <View style={styles.quarter}>
      <View style={styles.weekdayColumn}>
        <View style={styles.monthSlot} />
        {WEEKDAY_LETTERS.map((letter, index) => (
          <View key={index} style={styles.weekdaySlot}>
            <Text style={styles.axisText} maxFontSizeMultiplier={1}>{index % 2 === 0 && index < 5 ? letter : ""}</Text>
          </View>
        ))}
      </View>
      {weeks.map((week, weekIndex) => (
        <View key={weekIndex} style={styles.weekColumn}>
          <View style={styles.monthSlot}>
            <Text style={[styles.axisText, styles.monthText]} maxFontSizeMultiplier={1}>{labels[weekIndex]}</Text>
          </View>
          {week.map((cell, dayIndex) => (
            <Cell key={dayIndex} cell={cell} accentColor={accentColor} style={styles.quarterCell} />
          ))}
        </View>
      ))}
    </View>
  );
}

function WeekTotal({ trend, accentColor }) {
  const rising = trend.isNew || trend.percentChange >= 0;
  return (
    <View style={styles.weekTotal}>
      <Text style={[styles.weekValue, { color: accentColor }]}>{formatDuration(trend.thisWeek)}</Text>
      <View>
        <Text style={styles.weekLabel}>this week</Text>
        <Text style={[styles.weekChange, rising && styles.weekUp]}>
          {trend.isNew ? "New this week!" : `${rising ? "▲" : "▼"} ${Math.abs(trend.percentChange)}% on last week`}
        </Text>
      </View>
    </View>
  );
}

/**
 * @param {{
 *   heatmap: { date: string, focus_minutes: number }[],
 *   isElite: boolean,
 *   days: number,
 *   trend: { thisWeek: number, percentChange?: number, isNew: boolean } | null,
 *   accentColor: string,
 * }} props
 */
export default function ActivityCard({ heatmap, isElite, days, trend, accentColor }) {
  const weeks = activityWeeks(heatmap);
  const activeDays = heatmap.filter(day => day.focus_minutes > 0).length;
  const gridLabel = `Focus on each of the last ${days} days. ${activeDays} active days.`;

  return (
    <SectionCard title="Activity" detail={`last ${days} days`}>
      {isElite ? (
        <>
          {trend ? <WeekTotal trend={trend} accentColor={accentColor} /> : null}
          <View accessible accessibilityRole="image" accessibilityLabel={gridLabel}>
            <QuarterGrid weeks={weeks} accentColor={accentColor} />
          </View>
          <Text style={styles.activeLabel}>{activeDays} active days</Text>
        </>
      ) : (
        <View style={styles.monthRow}>
          <View>
            <Text style={[styles.activeValue, { color: accentColor }]}>{activeDays}</Text>
            <Text style={styles.activeLabel}>active days</Text>
          </View>
          <View accessible accessibilityRole="image" accessibilityLabel={gridLabel}>
            <MonthCalendar weeks={weeks} accentColor={accentColor} />
          </View>
        </View>
      )}
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  cell:       { borderRadius: 5 },
  cellEmpty:  { backgroundColor: "rgba(255,255,255,0.1)" },
  cellToday:  { borderWidth: 2, borderColor: COLORS.white },
  cellFuture: { borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", borderStyle: "dashed" },
  axisText:   { color: COLORS.textMuted, fontSize: 10, fontFamily: FONTS.monoBold, textAlign: "center" },

  monthRow:     { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 16 },
  activeValue:  { fontSize: 28, fontFamily: FONTS.black },
  activeLabel:  { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular },
  calendar:     { gap: 6 },
  calendarRow:  { flexDirection: "row", gap: 6 },
  calendarLetter: { width: 22 },
  calendarCell: { width: 22, height: 22 },

  quarter:       { flexDirection: "row", gap: 4 },
  weekdayColumn: { gap: 4, width: 12 },
  weekdaySlot:   { flex: 1, justifyContent: "center" },
  weekColumn:    { flex: 1, gap: 4 },
  monthSlot:     { height: 14, overflow: "visible" },
  monthText:     { position: "absolute", left: 0, width: 28, textAlign: "left" },
  quarterCell:   { width: "100%", aspectRatio: 1 },

  weekTotal:  { flexDirection: "row", alignItems: "flex-end", flexWrap: "wrap", gap: 12 },
  weekValue:  { fontSize: 36, fontFamily: FONTS.black },
  weekLabel:  { color: COLORS.white, fontSize: 13, fontFamily: FONTS.regular },
  weekChange: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.semiBold },
  weekUp:     { color: "#4ade80" },
});
