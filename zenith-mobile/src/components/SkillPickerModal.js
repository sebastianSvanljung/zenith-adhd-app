import React, { useRef } from "react";
import { Modal, View, Text, TouchableOpacity, Animated, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import SkillIcon from "./SkillIcon";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SKILLS } from "../constants/skills";
import { useReducedMotion } from "../hooks/useReducedMotion";

// One chip: a tick of selection haptics plus a brief pop on the tapped chip.
// The choice commits and the modal closes immediately on tap — the pop is
// decorative flavor that plays in parallel and never blocks the dismiss;
// waiting on it reads as lag, not polish. Its own component (not inlined in
// the .map() below) because each chip needs its own Animated.Value — hooks
// can only be called once per component instance, not once per loop iteration.
function SkillChip({ skillName, active, onSelect }) {
  const reduceMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const skillColor = SKILL_COLORS[skillName.toUpperCase()];

  const handlePress = () => {
    Haptics.selectionAsync();
    onSelect(skillName);
    if (reduceMotion) return;
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.12, useNativeDriver: true, speed: 40, bounciness: 10 }),
      Animated.spring(scale, { toValue: 1,    useNativeDriver: true, speed: 20, bounciness: 6  }),
    ]).start();
  };

  return (
    <Animated.View style={[styles.chipWrap, { transform: [{ scale }] }]}>
      <TouchableOpacity
        style={[
          styles.chip,
          active
            ? { borderColor: skillColor, backgroundColor: skillColor + "22" }
            : { borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.04)" },
        ]}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={skillName}
        accessibilityState={{ selected: active }}
      >
        <SkillIcon
          skill={skillName}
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
    </Animated.View>
  );
}

// The "Choose a skill" grid, shared by the mission form and the one-tap start of a
// scheduled Focus Together session, so picking a skill looks the same in both.
/** @param {{ visible: boolean, selected: string, onSelect: (skillName: string) => void, onClose: () => void }} props */
export default function SkillPickerModal({ visible, selected, onSelect, onClose }) {
  const handleSelect = (skillName) => {
    onSelect(skillName);
    onClose();
  };

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.card} onStartShouldSetResponder={() => true}>
          <Text style={styles.title}>Choose a skill</Text>
          <View style={styles.grid}>
            {SKILLS.map(skillName => (
              <SkillChip
                key={skillName}
                skillName={skillName}
                active={selected === skillName}
                onSelect={handleSelect}
              />
            ))}
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex:            1,
    backgroundColor: "rgba(0,0,0,0.75)",
    alignItems:      "center",
    justifyContent:  "center",
    padding:         24,
  },
  card: {
    width:           "100%",
    maxWidth:        360,
    backgroundColor: COLORS.surface,
    borderWidth:     1,
    borderColor:     COLORS.border,
    borderRadius:    16,
    padding:         20,
    gap:             14,
  },
  title: {
    color:      COLORS.accent,
    fontSize:   14,
    fontFamily: FONTS.bold,
    textAlign:  "center",
  },
  grid: {
    flexDirection:  "row",
    flexWrap:       "wrap",
    justifyContent: "center",
    gap:            8,
  },
  chipWrap: { width: "48%" },
  chip: {
    paddingHorizontal: 8,
    paddingVertical:   12,
    borderRadius:      12,
    borderWidth:       1,
    alignItems:        "center",
    justifyContent:    "center",
  },
  chipIcon: { marginBottom: 6 },
  chipText: {
    fontFamily:    FONTS.bold,
    fontSize:      11,
    fontWeight:    "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    textAlign:     "center",
  },
});
