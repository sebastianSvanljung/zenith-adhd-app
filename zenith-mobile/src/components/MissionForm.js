import React, { useState, useEffect } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { DURATIONS, LAST_SKILL_KEY, DEFAULT_SKILL } from "../constants/skills";
import SkillIcon from "./SkillIcon";
import SkillPickerModal from "./SkillPickerModal";
import DurationSlider from "./DurationSlider";
import DeepFocusRow from "./DeepFocusRow";
import SavedTasks from "./SavedTasks";
import { useUser } from "../context/UserContext";
import { useScheduledSessions } from "../context/ScheduledSessionContext";
import { useDeepFocusSwitch } from "../hooks/useDeepFocusSwitch";
import { isDeepFocusAvailable } from "../services/deepFocus";
import { fetchTaskTemplates, createTaskTemplate, deleteTaskTemplate } from "../services/api";
import { useHomeCardStyle } from "../hooks/useHomeCardStyle";
import { HOME_SURFACE } from "../constants/layout";

const LAST_DURATION_KEY = "zenith_last_duration";
const DEFAULT_DURATION  = 30;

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
  const [showSaved,      setShowSaved]      = useState(false);
  const deepFocus = useDeepFocusSwitch();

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
      await onStart({ taskName: taskName.trim(), durationMinutes: duration, skillName: skill, isDeepFocus: deepFocus.isOn });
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
    setShowSaved(false);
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

  const beginLabel = deepFocus.isOn
    ? `Begin Deep Focus · ${durationLabel} →`
    : `Begin ${durationLabel} · ${skill.toUpperCase()} →`;

  return (
    <View style={[styles.container, cardStyle]}>

      {isDeepFocusAvailable() && <DeepFocusRow {...deepFocus} accentColor={accentColor} />}

      <View style={styles.body}>
        <View style={styles.taskBlock}>
          <View style={styles.taskLine}>
            <TextInput
              style={styles.input}
              placeholder="Today I'll focus on..."
              placeholderTextColor="rgba(255,255,255,0.65)"
              value={taskName}
              onChangeText={setTaskName}
              maxLength={120}
              autoCorrect={false}
              returnKeyType="done"
            />
            <TouchableOpacity
              style={styles.savedButton}
              onPress={() => { Haptics.selectionAsync(); setShowSaved(shown => !shown); }}
              accessibilityRole="button"
              accessibilityLabel="Saved tasks"
              accessibilityState={{ expanded: showSaved }}
            >
              <Ionicons name={showSaved ? "bookmark" : "bookmark-outline"} size={20} color={COLORS.white} />
            </TouchableOpacity>
          </View>

          {showSaved && (
            <SavedTasks
              templates={templates}
              canSave={hasName}
              saving={savingTemplate}
              onUse={handleUseTemplate}
              onDelete={handleDeleteTemplate}
              onSave={handleSaveTemplate}
            />
          )}
        </View>

        <TouchableOpacity
          style={styles.skillPickerBtn}
          onPress={() => setShowSkillPicker(true)}
          accessibilityRole="button"
          accessibilityLabel={`Skill: ${skill}. Tap to change.`}
        >
          <SkillIcon skill={skill} size={18} color={SKILL_COLORS[skill.toUpperCase()]} />
          <Text style={styles.skillPickerText} numberOfLines={1}>{skill}</Text>
          <Ionicons name="chevron-down" size={14} color={COLORS.white} />
        </TouchableOpacity>

        <SkillPickerModal
          visible={showSkillPicker}
          selected={skill}
          onSelect={setSkill}
          onClose={() => setShowSkillPicker(false)}
        />

        {/* Duration: tap or drag to set */}
        <DurationSlider
          stops={DURATIONS}
          value={duration}
          onChange={setDuration}
          color={buttonColor}
          onDragStateChange={onScrubbingChange}
        />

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
        accessibilityLabel={startLock ? "A Focus Together session is about to start" : canStart ? `Begin ${durationLabel} ${skill} ${deepFocus.isOn ? "Deep Focus " : ""}session` : "Type a task above to begin"}
        accessibilityState={{ disabled: !canStart || busy }}
      >
        {busy
          ? <ActivityIndicator color={canStart ? "#030712" : accentColor} />
          : <Text style={[styles.startText, { color: canStart ? COLORS.onAccent : COLORS.textSoft }]}>
              {startLock ? "Focus Together starts soon" : canStart ? beginLabel : "Type a task above to begin"}
            </Text>
        }
      </TouchableOpacity>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({

  container: { borderWidth: 1, overflow: "hidden" },
  body:      { padding: 18, gap: 22 },

  taskBlock: { gap: 8 },
  taskLine: {
    flexDirection:     "row",
    alignItems:        "center",
    borderBottomWidth: 1.5,
    borderBottomColor: "rgba(255,255,255,0.28)",
  },
  input: {
    flex:            1,
    paddingVertical: 10,
    color:           COLORS.white,
    fontSize:        18,
    fontFamily:      FONTS.bold,
  },
  savedButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },

  skillPickerBtn: {
    alignSelf:         "center",
    flexDirection:     "row",
    alignItems:        "center",
    gap:               10,
    minHeight:         44,
    paddingHorizontal: 18,
    borderRadius:      22,
    backgroundColor:   HOME_SURFACE.seat,
  },
  skillPickerText: { color: COLORS.white, fontFamily: FONTS.bold, fontSize: 14 },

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
