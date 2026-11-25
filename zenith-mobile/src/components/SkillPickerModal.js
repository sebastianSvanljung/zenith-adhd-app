import React, { useEffect, useRef } from "react";
import { Modal, View, Text, Pressable, ScrollView, Animated, Easing, StyleSheet, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import SkillIcon from "./SkillIcon";
import PopupCard, { popupCardColor } from "./PopupCard";
import { useTheme } from "../context/ThemeContext";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";
import { SKILLS, SKILL_INFO } from "../constants/skills";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { tintOnto } from "../utils/tintOnto";

const SIDE_GUTTER     = 16;
const MAX_CARD_WIDTH  = 380;
const CARD_PADDING    = 16;
const GRID_GAP        = 8;
const GRID_COLUMNS    = 3;
const TILE_HEIGHT     = 98;
const GLYPH_SIZE      = 36;
const FADE_MS         = 200;
const MAX_HEIGHT_SHARE = 0.8;

// How much of the skill's own colour is mixed into its tile.
const TILE_TINT          = 0.12;
const TILE_TINT_PRESSED  = 0.18;
const TILE_TINT_SELECTED = 0.22;

// What a screen reader says about a tile: the first sentence of what the skill covers.
/** @param {string} text */
function firstSentence(text) {
  return text.split(". ")[0];
}

/** @param {{ skillName: string, selected: boolean, width: number, cardColor: string, reduceMotion: boolean, onSelect: (skillName: string) => void }} props */
function SkillTile({ skillName, selected, width, cardColor, reduceMotion, onSelect }) {
  const skillColor = SKILL_COLORS[skillName.toUpperCase()] ?? COLORS.accent;

  return (
    <Pressable
      onPress={() => onSelect(skillName)}
      accessibilityRole="button"
      accessibilityLabel={skillName}
      accessibilityHint={firstSentence(SKILL_INFO[skillName] ?? "")}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.tile,
        {
          width,
          backgroundColor: tintOnto(cardColor, skillColor, selected ? TILE_TINT_SELECTED : pressed ? TILE_TINT_PRESSED : TILE_TINT),
        },
        selected
          ? { borderWidth: 2, borderColor: skillColor, shadowColor: skillColor, shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } }
          : styles.tileBorder,
        pressed && !reduceMotion && styles.tilePressed,
      ]}
    >
      {selected && (
        <View style={[styles.check, { backgroundColor: skillColor }]}>
          <Ionicons name="checkmark" size={12} color={COLORS.onAccent} />
        </View>
      )}
      <SkillIcon skill={skillName} size={GLYPH_SIZE} color={skillColor} />
      <Text style={styles.tileName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.9} maxFontSizeMultiplier={1.2}>
        {skillName}
      </Text>
    </Pressable>
  );
}

// The "Choose a skill" grid, shared by the mission form and the one-tap start of a
// scheduled Focus Together session, so picking a skill looks the same in both. Every tile
// wears its skill's glyph and colour all the time; the current skill adds a border, a glow
// and a check, so selection is never colour alone.
/** @param {{ visible: boolean, selected: string, onSelect: (skillName: string) => void, onClose: () => void }} props */
export default function SkillPickerModal({ visible, selected, onSelect, onClose }) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { accentColor } = useTheme() || {};
  const reduceMotion = useReducedMotion();
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      fade.setValue(0);
      return undefined;
    }
    if (reduceMotion) {
      fade.setValue(1);
      return undefined;
    }
    const opening = Animated.timing(fade, { toValue: 1, duration: FADE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    opening.start();
    return () => opening.stop();
  }, [visible, reduceMotion]);

  // The choice commits and the modal closes in the same tick, so nothing ever waits on an animation.
  /** @param {string} skillName */
  const handleSelect = (skillName) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelect(skillName);
    onClose();
  };

  const cardWidth = Math.min(windowWidth - SIDE_GUTTER * 2, MAX_CARD_WIDTH);
  const gridWidth = cardWidth - CARD_PADDING * 2 - 2;
  const tileWidth = Math.floor((gridWidth - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS);
  const cardColor = popupCardColor(accentColor);

  return (
    <Modal transparent animationType="none" visible={visible} onRequestClose={onClose}>
      <Animated.View style={[styles.root, { opacity: fade }]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <PopupCard gutter={SIDE_GUTTER} maxWidth={MAX_CARD_WIDTH} padding={CARD_PADDING} gap={14} onAccessibilityEscape={onClose}>
          <View>
            <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.2}>Choose a skill</Text>
            <Text style={styles.subtitle} maxFontSizeMultiplier={1.2}>What this session trains</Text>
          </View>
          <ScrollView style={{ maxHeight: windowHeight * MAX_HEIGHT_SHARE - 100 }} showsVerticalScrollIndicator={false}>
            <View style={styles.grid}>
              {SKILLS.map(skillName => (
                <SkillTile
                  key={skillName}
                  skillName={skillName}
                  selected={selected === skillName}
                  width={tileWidth}
                  cardColor={cardColor}
                  reduceMotion={reduceMotion}
                  onSelect={handleSelect}
                />
              ))}
            </View>
          </ScrollView>
        </PopupCard>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root:     { flex: 1, alignItems: "center", justifyContent: "center" },
  title:    { color: COLORS.white, fontSize: 17, fontFamily: FONTS.semiBold },
  subtitle: { marginTop: 2, color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.mono },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP },
  tile: {
    height:         TILE_HEIGHT,
    borderRadius:   14,
    alignItems:     "center",
    justifyContent: "center",
    gap:            8,
    paddingHorizontal: 6,
  },
  tileBorder:  { borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  tilePressed: { transform: [{ scale: 0.96 }] },
  tileName:    { color: COLORS.white, fontSize: 13, fontFamily: FONTS.semiBold, textAlign: "center" },
  check: {
    position:       "absolute",
    top:            6,
    right:          6,
    width:          18,
    height:         18,
    borderRadius:   9,
    alignItems:     "center",
    justifyContent: "center",
  },
});
