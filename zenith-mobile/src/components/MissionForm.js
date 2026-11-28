import React, { useState, useEffect, useRef } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, ScrollView, Alert, Animated,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { DURATIONS, SKILL_INFO, LAST_SKILL_KEY, DEFAULT_SKILL } from "../constants/skills";
import SkillIcon from "./SkillIcon";
import SkillPickerModal from "./SkillPickerModal";
import DurationSlider from "./DurationSlider";
import { useUser } from "../context/UserContext";
import { useScheduledSessions } from "../context/ScheduledSessionContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { fetchTaskTemplates, createTaskTemplate, deleteTaskTemplate } from "../services/api";
import { useHomeCardStyle } from "../hooks/useHomeCardStyle";
import { HOME_SURFACE } from "../constants/layout";

const LAST_DURATION_KEY = "zenith_last_duration";
const DEFAULT_DURATION  = 30;

// One saved-template chip: a selection tick plus a brief pop on tap — the same
// "choose a thing" vocabulary as SkillPickerModal's chips, kept a notch lighter
// (smaller pop, no secondary haptic) because reusing a template is the more
// frequent, lower-stakes action of the two. The template fills in immediately;
// the pop is decorative flavor that plays in parallel and never blocks it. Long
// press gets its own heavier impact — it's the gesture that opens the destructive
// confirm Alert, so it earns a tap that reads as "that registered as something
// bigger," distinct from a plain tap. Its own component (not inlined in the
// .map() below) because each chip needs its own Animated.Value.
function TemplateChip({ template, onUse, onDelete }) {
  const reduceMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    Haptics.selectionAsync();
    onUse(template);
    if (reduceMotion) return;
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.08, useNativeDriver: true, speed: 40, bounciness: 10 }),
      Animated.spring(scale, { toValue: 1,    useNativeDriver: true, speed: 20, bounciness: 6  }),
    ]).start();
  };

  const handleLongPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onDelete(template);
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        style={styles.templateChip}
        onPress={handlePress}
        onLongPress={handleLongPress}
        accessibilityRole="button"
        accessibilityLabel={`Use template ${template.task_name}, ${template.duration_minutes} minutes`}
        accessibilityHint="Double tap to fill in this task. Long press to delete it."
      >
        <Text style={styles.templateChipText} numberOfLines={1}>{template.task_name}</Text>
        <Text style={styles.templateChipMeta}>{template.duration_minutes}m</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function MissionForm({ onStart, accentColor = COLORS.accent, onScrubbingChange }) {
  const { user, refreshToken } = useUser();
  const { startLock } = useScheduledSessions();
  const accountTier = user?.account_tier ?? 0;
  const cardStyle = useHomeCardStyle();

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

  useEffect(() => {
    refreshToken()
      .then(fetchTaskTemplates)
      .then(res => setTemplates(res.data || []))
      .catch(() => {});
  }, [accountTier, refreshToken]);

  const hasName = taskName.trim().length > 0;
  // While a scheduled Focus Together session is about to begin, starting a different
  // one is refused by the server too; saying so here beats a failed tap.
  const canStart = hasName && !startLock;
  const buttonColor   = skill ? SKILL_COLORS[skill.toUpperCase()] : accentColor;
  const durationLabel = DURATIONS.find(option => option.mins === duration)?.label ?? `${duration} Min`;

  const handleStart = async () => {
    if (!canStart || busy) return;
    // Medium, not Heavy: starting a session carries less weight than finishing
    // one (SessionScreen.js's own mount haptic uses this same Medium weight;
    // ContractCard.js's session-complete action is the one that earns Heavy).
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setBusy(true);
    try {
      await onStart({ taskName: taskName.trim(), durationMinutes: duration, skillName: skill });
      AsyncStorage.multiSet([[LAST_SKILL_KEY, skill], [LAST_DURATION_KEY, String(duration)]]).catch(() => {});
      setTaskName("");
      // No success haptic here: SessionScreen.js fires its own impactAsync(Medium)
      // on mount, which happens almost immediately after this resolves (the
      // Dashboard swaps this form out for SessionScreen). A second haptic here
      // would double up back-to-back with that one, not fill a real gap.
    } catch (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      // A refusal (the task limit, a scheduled session about to begin) explains itself.
      Alert.alert("Couldn't start the session", error.response?.data?.message ?? "Try again in a moment.");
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
            setTemplates(prev => prev.filter(savedTemplate => savedTemplate.id !== template.id));
            deleteTaskTemplate(template.id).catch(() => {});
          },
        },
      ],
    );
  };

  const handleSaveTemplate = async () => {
    if (!hasName || savingTemplate) return;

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
    <View style={[styles.container, cardStyle]}>

      {/* Saved templates — everyone gets at least one, see TIER_MAX_TEMPLATES */}
      {templates.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, { borderColor: accentColor + "55", backgroundColor: accentColor + "14" }]}>QUICK START</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.skillRow}>
            {templates.map(template => (
              <TemplateChip
                key={template.id}
                template={template}
                onUse={handleUseTemplate}
                onDelete={handleDeleteTemplate}
              />
            ))}
          </ScrollView>
        </>
      )}

      {/* Task name input */}
      <TextInput
        style={[styles.input, { borderColor: skill ? SKILL_COLORS[skill.toUpperCase()] + "55" : "rgba(255,255,255,0.1)" }]}
        placeholder="Today I'll focus on..."
        placeholderTextColor="rgba(255,255,255,0.65)"
        value={taskName}
        onChangeText={setTaskName}
        maxLength={120}
        autoCorrect={false}
        returnKeyType="done"
      />

      <Text style={[styles.sectionLabel, { borderColor: accentColor + "55", backgroundColor: accentColor + "14" }]}>SKILL</Text>
      <TouchableOpacity
        style={[styles.skillPickerBtn, { borderColor: SKILL_COLORS[skill.toUpperCase()] + "55" }]}
        onPress={() => setShowSkillPicker(true)}
        accessibilityRole="button"
        accessibilityLabel={`Skill: ${skill}. Tap to change.`}
      >
        <View style={styles.skillPickerLeft}>
          <View style={styles.skillPickerSeat}>
            <SkillIcon skill={skill} size={15} color={SKILL_COLORS[skill.toUpperCase()]} />
          </View>
          <Text style={styles.skillPickerText} numberOfLines={1}>
            {skill.toUpperCase()}
          </Text>
        </View>
        <Text style={styles.skillPickerChevron}>▾</Text>
      </TouchableOpacity>

      <SkillPickerModal
        visible={showSkillPicker}
        selected={skill}
        onSelect={setSkill}
        onClose={() => setShowSkillPicker(false)}
      />

      {/* What the selected skill actually covers */}
      {skill && (
        <Text style={styles.skillHint}>{SKILL_INFO[skill]}</Text>
      )}

      {/* Duration — tap or drag to set */}
      <Text style={[styles.sectionLabel, { borderColor: accentColor + "55", backgroundColor: accentColor + "14" }]}>DURATION</Text>
      <DurationSlider
        stops={DURATIONS}
        value={duration}
        onChange={setDuration}
        color={buttonColor}
        onDragStateChange={onScrubbingChange}
      />

      {/* Save as template (Free gets 1, PRO/ELITE get more — see TIER_MAX_TEMPLATES) */}
      {hasName && (
        <TouchableOpacity
          style={styles.saveTemplateBtn}
          onPress={handleSaveTemplate}
          disabled={savingTemplate}
          accessibilityRole="button"
          accessibilityLabel="Save this task as a template"
        >
          {savingTemplate
            ? <ActivityIndicator size="small" color={accentColor} />
            : <Text style={styles.saveTemplateText}>
                + Save as Template
              </Text>
          }
        </TouchableOpacity>
      )}

      {/* Start button. Disabled state gets a faint outline in the active skill's color —
          a preview of what it becomes the moment a task name is typed, rather than the
          flat gray of something broken. Enabled repeats duration + skill (not the task
          name, which has no length limit and would risk wrapping in an all-caps button)
          so the two easiest things to mis-tap get one last glance before committing. */}
      <TouchableOpacity
        style={[
          styles.startBtn,
          canStart
            ? [styles.startBtnReady, { backgroundColor: accentColor }]
            : { borderColor: buttonColor + "55", backgroundColor: "rgba(255,255,255,0.04)" },
        ]}
        onPress={handleStart}
        disabled={!canStart || busy}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={startLock ? "A Focus Together session is about to start" : canStart ? `Begin ${durationLabel} ${skill} session` : "Type a task above to begin"}
        accessibilityState={{ disabled: !canStart || busy }}
      >
        {busy
          ? <ActivityIndicator color={canStart ? "#030712" : accentColor} />
          : <Text style={[styles.startText, { color: canStart ? COLORS.onAccent : COLORS.textSoft }]}>
              {startLock ? "Focus Together starts soon" : canStart ? `Begin ${durationLabel} · ${skill.toUpperCase()} →` : "Type a task above to begin"}
            </Text>
        }
      </TouchableOpacity>

    </View>
  );
}

const styles = StyleSheet.create({

  container: {
    borderWidth: 1,
    padding:     20,
    gap:         12,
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
    color:             COLORS.white,
    fontFamily:        FONTS.monoBold,
    fontSize:          12,
    letterSpacing:     3,
    textTransform:     "uppercase",
    textAlign:         "center",
    alignSelf:         "center",
    paddingVertical:   5,
    paddingHorizontal: 14,
    borderRadius:      20,
    borderWidth:       1,
  },

  skillRow: {
    flexDirection: "row",
    gap:           8,
    paddingVertical: 2,
  },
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
  skillPickerSeat: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: HOME_SURFACE.seat },
  skillPickerText: {
    color:         COLORS.white,
    fontFamily:    FONTS.bold,
    fontSize:      13,
    fontWeight:    "700",
    letterSpacing: 1,
    textAlign:     "center",
  },
  skillPickerChevron: {
    color:    COLORS.textSoft,
    fontSize: 13,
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
    fontSize: 11,
    color:      COLORS.textSoft,
    marginTop:  2,
  },

  saveTemplateBtn: {
    alignItems: "center",
    paddingVertical: 4,
  },
  saveTemplateText: {
    color:         COLORS.white,
    fontFamily:    FONTS.bold,
    fontSize:      12,
    letterSpacing: 0.3,
  },

  skillHint: {
    color:             COLORS.textSoft,
    fontSize:          11,
    fontFamily:        FONTS.regular,
    fontStyle:         "italic",
    textAlign:         "center",
    paddingHorizontal: 4,
  },

  startBtn: {
    backgroundColor:   "rgba(255,255,255,0.12)",
    borderWidth:       1,
    borderRadius:      10,
    paddingVertical:   16,
    alignItems:        "center",
    marginTop:         2,
  },
  // A dark outline keeps the button's edge clear on a pale sky.
  startBtnReady: { borderWidth: 2, borderColor: COLORS.onAccent },
  startText: {
    fontFamily:    FONTS.black,
    fontSize:      14,
    fontWeight:    "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
});
