import React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import SectionCard from "./SectionCard";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { formatDuration } from "../utils/formatDuration";

/**
 * The window's totals in one line, then what counts for the whole account.
 * Leave out `onExport` for a plan without CSV export.
 * @param {{
 *   count: number,
 *   minutes: number,
 *   period: string,
 *   prestiges: number,
 *   lifetimeXP: number,
 *   accentColor: string,
 *   exporting: boolean,
 *   onExport?: () => void,
 * }} props
 */
export default function HistorySummary({ count, minutes, period, prestiges, lifetimeXP, accentColor, exporting, onExport }) {
  return (
    <SectionCard>
      <View style={styles.row}>
        <View style={styles.totals}>
          <Text style={styles.total}>{count} {count === 1 ? "session" : "sessions"}, {formatDuration(minutes)}</Text>
          <Text style={styles.muted}>{period}</Text>
        </View>
        {onExport && (
          <TouchableOpacity
            style={styles.exportButton}
            onPress={onExport}
            disabled={exporting}
            accessibilityRole="button"
            accessibilityLabel="Export CSV"
            accessibilityState={{ busy: exporting }}
          >
            {exporting
              ? <ActivityIndicator color={accentColor} />
              : <Ionicons name="share-outline" size={18} color={accentColor} />}
          </TouchableOpacity>
        )}
      </View>

      {(prestiges > 0 || lifetimeXP > 0) && (
        <View style={styles.allTime} accessible>
          <View style={styles.lifetime}>
            {prestiges > 0 && (
              <Text style={styles.prestige}>✦ {prestiges} {prestiges === 1 ? "prestige" : "prestiges"}</Text>
            )}
            <Text style={styles.muted}>{lifetimeXP.toLocaleString()} XP</Text>
          </View>
          <Text style={styles.muted}>all time</Text>
        </View>
      )}
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  row:    { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  totals: { flex: 1, gap: 2 },
  total:  { color: COLORS.white, fontSize: 20, fontFamily: FONTS.black },
  muted:  { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular },
  exportButton: {
    width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center", justifyContent: "center",
  },
  allTime:  { flexDirection: "row", justifyContent: "space-between", gap: 12, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)", paddingTop: 12 },
  lifetime: { flexDirection: "row", flexWrap: "wrap", gap: 10, flex: 1 },
  prestige: { color: COLORS.gold, fontSize: 12, fontFamily: FONTS.bold },
});
