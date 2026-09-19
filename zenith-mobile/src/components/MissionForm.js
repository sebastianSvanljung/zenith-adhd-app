import React, { useState, useEffect } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, ScrollView, Alert, Modal,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SKILLS, DURATIONS, SKILL_INFO, SKILL_ICONS } from "../constants/skills";
import { useUser } from "../context/UserContext";
import { fetchTaskTemplates, createTaskTemplate, deleteTaskTemplate } from "../services/api";

const LAST_SKILL_KEY    = "zenith_last_skill";
const LAST_DURATION_KEY = "zenith_last_duration";
const DEFAULT_SKILL     = "Resolve";
const DEFAULT_DURATION  = 30;

export default function MissionForm({ onStart, accentColor = "#22d3ee", focusSessionId = null, initialDurationMinutes = null }) {
  const { user } = useUser();
  const accountTier = user?.account_tier ?? 0;

  const [taskName, setTaskName] = useState("");
  const [duration, setDuration] = useState(DEFAULT_DURATION);
  const [skill,    setSkill]    = useState(DEFAULT_SKILL);
  const [showSkillPicker, setShowSkillPicker] = useState(false);
  const [busy,     setBusy]     = useState(false);
  const [templates,      setTemplates]      = useState([]);
  const [savingTemplate, setSavingTemplate] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet([LAST_SKILL_KEY, LAST_DURATION_KEY])
      .then(([[, lastSkill], [, lastDuration]]) => {
        if (lastSkill) setSkill(lastSkill);
        if (lastDuration) setDuration(Number(lastDuration));
      })
      .catch(() => {});
  }, []);

  // A scheduled Focus Together session's agreed-on duration takes priority
  // over whatever duration was last used — starting from that screen should
  // land here already set to what was actually agreed with the friend.
  useEffect(() => {
    if (initialDurationMinutes) setDuration(initialDurationMinutes);
  }, [initialDurationMinutes]);

  // No point calling the API for a tier that can't have any templates.
  useEffect(() => {
    if (accountTier <= 0) { setTemplates([]); return; }
    fetchTaskTemplates()
      .then(res => setTemplates(res.data || []))
      .catch(() => {});
  }, [accountTier]);

  const canStart = taskName.trim().length > 0;

  const handleStart = async () => {
    if (!canStart || busy) return;
    setBusy(true);
    try {
      await onStart({ taskName: taskName.trim(), durationMinutes: duration, skillName: skill, focusSessionId });
      AsyncStorage.multiSet([[LAST_SKILL_KEY, skill], [LAST_DURATION_KEY, String(duration)]]).catch(() => {});
      setTaskName("");
    } finally { setBusy(false); }
  };

  const handleUseTemplate = (template) => {
    setTaskName(template.task_name);
    if (template.skill_name) setSkill(template.skill_name);
    setDuration(template.duration_minutes);
  };

  const handleDeleteTemplate = (template) => {
    Alert.alert(
      "Delete Template",
      `Remove "${template.task_name}" from your saved templates?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            setTemplates(prev => prev.filter(t => t.id !== template.id));
            deleteTaskTemplate(template.id).catch(() => {});
          },
        },
      ],
    );
  };

  const handleSaveTemplate = async () => {
    if (!canStart || savingTemplate) return;

    setSavingTemplate(true);
    try {
      const res = await createTaskTemplate({
        taskName: taskName.trim(),
        durationMinutes: duration,
        skillName: skill,
      });
      setTemplates(prev => [...prev, res.data]);
    } catch (err) {
      Alert.alert(
        "Couldn't Save Template",
        err.response?.data?.message || "Something went wrong — try again.",
      );
    } finally {
      setSavingTemplate(false);
    }
  };

  return (
    <View style={styles.container}>

      {/* Saved templates (PRO+) */}
      {templates.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, { color: accentColor, borderBottomColor: accentColor + "38" }]}>QUICK START</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.skillRow}>
            {templates.map(template => (
              <TouchableOpacity
                key={template.id}
                style={styles.templateChip}
                onPress={() => handleUseTemplate(template)}
                onLongPress={() => handleDeleteTemplate(template)}
                accessibilityRole="button"
                accessibilityLabel={`Use template ${template.task_name}, ${template.duration_minutes} minutes`}
                accessibilityHint="Double tap to fill in this task. Long press to delete it."
              >
                <Text style={styles.templateChipText} numberOfLines={1}>{template.task_name}</Text>
                <Text style={styles.templateChipMeta}>{template.duration_minutes}m</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </>
      )}

      {/* Task name input */}
      <TextInput
        style={[styles.input, { borderColor: skill ? SKILL_COLORS[skill.toUpperCase()] + "55" : "rgba(255,255,255,0.1)" }]}
        placeholder="What are you working on?"
        placeholderTextColor="rgba(255,255,255,0.3)"
        value={taskName}
        onChangeText={setTaskName}
        maxLength={120}
        autoCorrect={false}
        returnKeyType="done"
      />

      <Text style={[styles.sectionLabel, { color: accentColor, borderBottomColor: accentColor + "38" }]}>SKILL</Text>
      <TouchableOpacity
        style={[styles.skillPickerBtn, { borderColor: SKILL_COLORS[skill.toUpperCase()] + "55" }]}
        onPress={() => setShowSkillPicker(true)}
        accessibilityRole="button"
        accessibilityLabel={`Skill: ${skill}. Tap to change.`}
      >
        <View style={styles.skillPickerLeft}>
          <Ionicons name={SKILL_ICONS[skill.toUpperCase()]} size={15} color={SKILL_COLORS[skill.toUpperCase()]} />
          <Text style={[styles.skillPickerText, { color: SKILL_COLORS[skill.toUpperCase()] }]} numberOfLines={1}>
            {skill.toUpperCase()}
          </Text>
        </View>
        <Text style={styles.skillPickerChevron}>▾</Text>
      </TouchableOpacity>

      <Modal
        transparent
        animationType="fade"
        visible={showSkillPicker}
        onRequestClose={() => setShowSkillPicker(false)}
      >
        <TouchableOpacity
          style={styles.pickerOverlay}
          activeOpacity={1}
          onPress={() => setShowSkillPicker(false)}
        >
          <View style={styles.pickerCard} onStartShouldSetResponder={() => true}>
            <Text style={styles.pickerTitle}>Choose a skill</Text>
            <View style={styles.pickerGrid}>
              {SKILLS.map(skillName => {
                const skillColor = SKILL_COLORS[skillName.toUpperCase()];
                const active     = skill === skillName;
                return (
                  <TouchableOpacity
                    key={skillName}
                    style={[
                      styles.pickerChip,
                      active
                        ? { borderColor: skillColor, backgroundColor: skillColor + "22" }
                        : { borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.04)" },
                    ]}
                    onPress={() => { setSkill(skillName); setShowSkillPicker(false); }}
                    accessibilityRole="button"
                    accessibilityLabel={skillName}
                    accessibilityState={{ selected: active }}
                  >
                    <Ionicons
                      name={SKILL_ICONS[skillName.toUpperCase()]}
                      size={18}
                      color={active ? skillColor : "rgba(255,255,255,0.5)"}
                      style={styles.chipIcon}
                    />
                    <Text
                      style={[styles.chipText, { color: active ? skillColor : "rgba(255,255,255,0.6)" }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.95}
                    >
                      {skillName.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Example tasks for selected skill */}
      {skill && (
        <Text style={styles.skillHint}>e.g. {SKILL_INFO[skill]}</Text>
      )}

      {/* Duration buttons */}
      <Text style={[styles.sectionLabel, { color: accentColor, borderBottomColor: accentColor + "38" }]}>DURATION</Text>
      <View style={styles.durGrid}>
        {[DURATIONS.slice(0, 3), DURATIONS.slice(3)].map((row, rowIndex) => (
          <View key={rowIndex} style={styles.durRow}>
            {row.map(dur => {
              const isActive    = duration === dur.mins;
              const buttonColor = skill ? SKILL_COLORS[skill.toUpperCase()] : accentColor;
              return (
                <TouchableOpacity
                  key={dur.mins}
                  style={[
                    styles.durBtn,
                    isActive && { borderColor: buttonColor, backgroundColor: buttonColor + "1a" },
                  ]}
                  onPress={() => setDuration(dur.mins)}
                  accessibilityRole="button"
                  accessibilityLabel={`${dur.label} session`}
                  accessibilityState={{ selected: isActive }}
                >
                  <Text style={[styles.durLabel, isActive && { color: buttonColor }]}>{dur.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {/* Save as template (PRO+) */}
      {canStart && accountTier > 0 && (
        <TouchableOpacity
          style={styles.saveTemplateBtn}
          onPress={handleSaveTemplate}
          disabled={savingTemplate}
          accessibilityRole="button"
          accessibilityLabel="Save this task as a template"
        >
          {savingTemplate
            ? <ActivityIndicator size="small" color={accentColor} />
            : <Text style={[styles.saveTemplateText, { color: accentColor }]}>
                + Save as Template
              </Text>
          }
        </TouchableOpacity>
      )}

      {/* Start button */}
      <TouchableOpacity
        style={[
          styles.startBtn,
          canStart
            ? { backgroundColor: accentColor, borderColor: accentColor }
            : { borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(255,255,255,0.04)" },
        ]}
        onPress={handleStart}
        disabled={!canStart || busy}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={canStart ? `Begin ${duration} minute session` : "Name your task to begin"}
        accessibilityState={{ disabled: !canStart || busy }}
      >
        {busy
          ? <ActivityIndicator color={canStart ? "#030712" : accentColor} />
          : <Text style={[styles.startText, { color: canStart ? "#030712" : "rgba(255,255,255,0.55)" }]}>
              {canStart ? `Begin ${duration} Min Session →` : "Name your task to begin"}
            </Text>
        }
      </TouchableOpacity>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "rgba(0,0,0,0.25)",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.08)",
    borderRadius:    18,
    padding:         20,
    gap:             12,
  },

  input: {
    backgroundColor:   "rgba(0,0,0,0.3)",
    borderWidth:       1,
    borderRadius:      10,
    paddingHorizontal: 16,
    paddingVertical:   14,
    color:             "#fff",
    fontSize:          14,
    fontFamily:        FONTS.semiBold,
  },

  sectionLabel: {
    fontFamily:     FONTS.monoBold,
    fontSize:       11,
    fontWeight:     "900",
    letterSpacing:  3,
    textTransform:  "uppercase",
    textAlign:      "center",
    paddingBottom:  6,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(34,211,238,0.22)",
  },

  skillRow: {
    flexDirection: "row",
    gap:           8,
    paddingVertical: 2,
  },
  chipText: {
    fontFamily:    FONTS.bold,
    fontSize:      11,
    fontWeight:    "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    textAlign:     "center",
  },
  chipIcon: { marginBottom: 6 },

  skillPickerBtn: {
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "space-between",
    backgroundColor:   "rgba(255,255,255,0.04)",
    borderWidth:       1,
    borderRadius:      10,
    paddingHorizontal: 16,
    paddingVertical:   14,
  },
  skillPickerLeft: {
    flexDirection: "row",
    alignItems:    "center",
    gap:           10,
  },
  skillPickerText: {
    fontFamily:    FONTS.bold,
    fontSize:      13,
    fontWeight:    "700",
    letterSpacing: 1,
    textAlign:     "center",
  },
  skillPickerChevron: {
    color:    "rgba(255,255,255,0.4)",
    fontSize: 13,
  },

  pickerOverlay: {
    flex:            1,
    backgroundColor: "rgba(0,0,0,0.75)",
    alignItems:      "center",
    justifyContent:  "center",
    padding:         24,
  },
  pickerCard: {
    width:           "100%",
    maxWidth:        360,
    backgroundColor: COLORS.surface,
    borderWidth:     1,
    borderColor:     COLORS.border,
    borderRadius:    16,
    padding:         20,
    gap:             14,
  },
  pickerTitle: {
    color:         COLORS.accent,
    fontSize:      14,
    fontFamily:    FONTS.bold,
    textAlign:     "center",
  },
  pickerGrid: {
    flexDirection:  "row",
    flexWrap:       "wrap",
    justifyContent: "center",
    gap:            8,
  },
  pickerChip: {
    width:             "48%",
    paddingHorizontal: 8,
    paddingVertical:   12,
    borderRadius:      12,
    borderWidth:       1,
    alignItems:        "center",
    justifyContent:    "center",
  },

  templateChip: {
    paddingHorizontal: 12,
    paddingVertical:   8,
    borderRadius:      10,
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.1)",
    backgroundColor:   "rgba(255,255,255,0.04)",
    maxWidth:          140,
  },
  templateChipText: {
    fontFamily: FONTS.bold,
    fontSize:   11,
    color:      "#fff",
  },
  templateChipMeta: {
    fontFamily: FONTS.regular,
    fontSize:   10,
    color:      "rgba(255,255,255,0.4)",
    marginTop:  2,
  },

  saveTemplateBtn: {
    alignItems: "center",
    paddingVertical: 4,
  },
  saveTemplateText: {
    fontFamily:    FONTS.bold,
    fontSize:      12,
    letterSpacing: 0.3,
  },

  skillHint: {
    color:             COLORS.textMuted,
    fontSize:          11,
    fontFamily:        FONTS.regular,
    fontStyle:         "italic",
    textAlign:         "center",
    paddingHorizontal: 4,
  },

  durGrid: {
    gap: 8,
  },
  durRow: {
    flexDirection:  "row",
    justifyContent: "center",
    gap:            8,
  },
  durBtn: {
    flex:            1,
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.1)",
    borderRadius:    8,
    paddingVertical: 10,
    alignItems:      "center",
  },
  durLabel: {
    fontFamily:    FONTS.monoBold,
    fontSize:      12,
    fontWeight:    "700",
    letterSpacing: 1,
    color:         "rgba(255,255,255,0.7)",
    textTransform: "uppercase",
  },

  startBtn: {
    backgroundColor:   "rgba(255,255,255,0.12)",
    borderWidth:       1,
    borderRadius:      10,
    paddingVertical:   16,
    alignItems:        "center",
    marginTop:         2,
  },
  startText: {
    fontFamily:    FONTS.black,
    fontSize:      14,
    fontWeight:    "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
});
