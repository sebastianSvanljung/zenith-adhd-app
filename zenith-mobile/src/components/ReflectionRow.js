import React, { useState, useEffect, useRef } from "react";
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Animated } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTasks } from "../context/TaskContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";

// The numbers are what the server stores, so they must stay 1, 2, 3.
export const REFLECTION_LEVELS = [
  { rating: 1, label: "Locked in" },
  { rating: 2, label: "Okay" },
  { rating: 3, label: "Distracted" },
];

const NOTE_MAX_LENGTH = 280;
const FADE_MS = 200;

// "How did that go" — three taps and an optional one-line note, shown under a
// finished session's reward and again in History. Nothing here is required: the
// rating saves the instant it is tapped, the note saves when its field loses
// focus, and the row never blocks the button next to it.
export default function ReflectionRow({ taskId, skillColor, initialRating = null, initialNote = "", onSaved = null }) {
  const { handleSaveReflection } = useTasks();
  const reduceMotion = useReducedMotion();
  const fade = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  const [rating, setRating]     = useState(initialRating);
  const [note, setNote]         = useState(initialNote);
  const [showNote, setShowNote] = useState(Boolean(initialNote));

  // The note as the server last saw it, so a blur or an unmount only sends a real change.
  const savedNote = useRef(initialNote);

  // The unmount cleanup below runs long after the render that created it, so it
  // reads the newest values from here instead of from its own stale closure.
  const latest = useRef({ note, taskId, handleSaveReflection, onSaved });
  useEffect(() => {
    latest.current = { note, taskId, handleSaveReflection, onSaved };
  });

  useEffect(() => {
    if (reduceMotion) { fade.setValue(1); return; }
    Animated.timing(fade, { toValue: 1, duration: FADE_MS, useNativeDriver: true }).start();
  }, [reduceMotion, fade]);

  const saveNote = () => {
    const current = latest.current;
    if (current.note === savedNote.current) return;
    savedNote.current = current.note;
    current.handleSaveReflection(current.taskId, { note: current.note });
    current.onSaved?.({ note: current.note.trim() || null });
  };

  // The card can disappear at any moment (Continue, the idle timeout, leaving the
  // screen) — while the note field is still focused, or before it ever blurred.
  // The unmount cleanup is what catches all of those in one place.
  useEffect(() => saveNote, []);

  const chooseRating = (value) => {
    if (value === rating) return;
    Haptics.selectionAsync();
    setRating(value);
    handleSaveReflection(taskId, { rating: value });
    onSaved?.({ rating: value });
  };

  return (
    <Animated.View style={[styles.wrap, { opacity: fade }]}>
      {/* The question, with the way to add a note centered right underneath it. */}
      <View style={styles.header}>
        <Text style={styles.caption}>HOW DID THE SESSION GO?</Text>
        {!showNote && (
          <TouchableOpacity
            style={styles.noteLink}
            onPress={() => setShowNote(true)}
            hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
            accessibilityRole="button"
            accessibilityLabel="Add a note"
          >
            <Ionicons name="create-outline" size={14} color={skillColor} />
            <Text style={[styles.noteLinkText, { color: skillColor }]}>Add a note</Text>
          </TouchableOpacity>
        )}
      </View>

      <View
        style={styles.chips}
        accessibilityRole="radiogroup"
        accessibilityLabel="How did the session go?"
      >
        {REFLECTION_LEVELS.map((level) => {
          const active = rating === level.rating;
          return (
            <TouchableOpacity
              key={level.rating}
              style={[styles.chip, active && { borderColor: skillColor, backgroundColor: skillColor + "22" }]}
              onPress={() => chooseRating(level.rating)}
              activeOpacity={0.8}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={level.label}
            >
              <Text style={[styles.chipText, active && { color: skillColor }]}>{level.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Only the link opens the keyboard, never a rating tap. A note that
          already exists is shown without grabbing focus. */}
      {showNote && (
        <TextInput
          style={styles.noteInput}
          value={note}
          onChangeText={setNote}
          onBlur={saveNote}
          placeholder="One line about it"
          placeholderTextColor="rgba(255,255,255,0.45)"
          maxLength={NOTE_MAX_LENGTH}
          returnKeyType="done"
          autoFocus={!initialNote}
          accessibilityLabel="Session note"
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap:    { alignSelf: "stretch", alignItems: "center", gap: 8 },
  header: { alignSelf: "stretch", alignItems: "center", gap: 4 },
  caption: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 1.4, color: COLORS.textMuted },
  chips:   { flexDirection: "row", alignSelf: "stretch", gap: 8 },
  chip: {
    flex:              1,
    minHeight:         44,
    alignItems:        "center",
    justifyContent:    "center",
    borderWidth:       1,
    borderColor:       COLORS.border,
    borderRadius:      8,
    paddingHorizontal: 4,
  },
  chipText:  { fontFamily: FONTS.semiBold, fontSize: 12, color: "rgba(255,255,255,0.7)" },
  noteLink:     { flexDirection: "row", alignItems: "center", gap: 5 },
  noteLinkText: { fontFamily: FONTS.semiBold, fontSize: 12 },
  noteInput: {
    alignSelf:         "stretch",
    minHeight:         44,
    borderWidth:       1,
    borderColor:       COLORS.border,
    borderRadius:      8,
    paddingHorizontal: 12,
    fontFamily:        FONTS.regular,
    fontSize:          13,
    color:             COLORS.text,
  },
});
