import React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { HOME_SURFACE } from "../constants/layout";

/**
 * The saved tasks, shown under the task line when its bookmark is tapped. Tapping one fills in
 * the form, holding one deletes it.
 */
export default function SavedTasks({ templates, canSave, saving, onUse, onDelete, onSave }) {
  return (
    <View style={styles.panel}>
      {templates.map(template => (
        <TouchableOpacity
          key={template.id}
          style={styles.row}
          onPress={() => { Haptics.selectionAsync(); onUse(template); }}
          onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onDelete(template); }}
          accessibilityRole="button"
          accessibilityLabel={`Use template ${template.task_name}, ${template.duration_minutes} minutes`}
          accessibilityHint="Double tap to fill in this task. Long press to delete it."
        >
          <View style={[styles.dot, { backgroundColor: SKILL_COLORS[(template.skill_name || "").toUpperCase()] ?? COLORS.white }]} />
          <Text style={styles.name} numberOfLines={1}>{template.task_name}</Text>
          <Text style={styles.minutes}>{template.duration_minutes}m</Text>
        </TouchableOpacity>
      ))}

      {canSave ? (
        <TouchableOpacity
          style={styles.row}
          onPress={onSave}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Save this task as a template"
        >
          {saving
            ? <ActivityIndicator size="small" color={COLORS.white} />
            : <Text style={styles.save}>Save this task</Text>}
        </TouchableOpacity>
      ) : (
        <View style={styles.row}>
          <Text style={styles.hint}>
            {templates.length > 0 ? "Type a task to save a new one" : "Nothing saved yet. Type a task, then save it here"}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel:   { backgroundColor: HOME_SURFACE.seat, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 4 },
  row:     { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
  dot:     { width: 8, height: 8, borderRadius: 4 },
  name:    { flex: 1, color: COLORS.white, fontSize: 14, fontFamily: FONTS.semiBold },
  minutes: { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.monoBold },
  save:    { color: "#a5ebe8", fontSize: 13, fontFamily: FONTS.bold },
  hint:    { flex: 1, color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.regular },
});
