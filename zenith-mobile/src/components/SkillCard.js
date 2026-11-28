import React, { useEffect, useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import SkillIcon from "./SkillIcon";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { HOME_SURFACE, SKILL_CARD } from "../constants/layout";
import { skillCardLook, prestigeButtonColor } from "../utils/skillCardLook";
import { popupCardColor } from "../utils/popupCardColor";
import { homeSurface } from "../utils/homeSurface";
import { tintOnto } from "../utils/tintOnto";
import { toRoman } from "../utils/toRoman";

const LONGEST_ROMAN = 4;
// The glyph is a little smaller on a hollow tile, and again inside the prestige ring.
const GLYPH_SIZE = { solid: 30, hollow: 28, ringed: 26, ready: 30 };

// "III", but 38 rather than XXXVIII, so the mark never squeezes the level beside it.
function prestigeMarkFor(prestigeLevel) {
  const roman = toRoman(prestigeLevel);
  return roman.length > LONGEST_ROMAN ? String(prestigeLevel) : roman;
}

// The square holding the skill's glyph. How it is built says what state the skill is in.
function IconTile({ skillName, look, readyFill = null }) {
  if (readyFill) {
    return (
      <View style={[styles.tile, { backgroundColor: COLORS.onAccent }]}>
        <SkillIcon skill={skillName} size={GLYPH_SIZE.ready} color={readyFill} />
      </View>
    );
  }
  if (look.isPrestiged) {
    return (
      <View style={[styles.tile, styles.prestigeRing]}>
        <View style={[styles.ringedTile, { backgroundColor: look.color }]}>
          <SkillIcon skill={skillName} size={GLYPH_SIZE.ringed} color={COLORS.onAccent} />
        </View>
      </View>
    );
  }
  const isHollow = look.tile === "hollow";
  return (
    <View style={[styles.tile, isHollow ? [styles.hollowTile, { borderColor: look.color }] : [styles.solidTile, { backgroundColor: look.color }]]}>
      <SkillIcon skill={skillName} size={isHollow ? GLYPH_SIZE.hollow : GLYPH_SIZE.solid} color={isHollow ? look.color : COLORS.onAccent} />
    </View>
  );
}

// What the card looks like is decided in utils/skillCardLook.js; this only paints it. Each
// card shares Home's see-through surface and carries its skill's colour, so twelve cards can
// be told apart before anything is read.
export default function SkillCard({ skill, onPrestige, previewXP = 0, accentColor = COLORS.accent }) {
  const currentLevel  = skill.current_level ?? 0;
  const currentXP     = skill.current_xp ?? 0;
  const nextLevelXP   = Math.max(skill.next_level_xp ?? 100, 1);
  const skillName     = skill.skill_name || "";

  const look = skillCardLook({
    skill,
    skillColor:    SKILL_COLORS[skillName.toUpperCase()],
    fallbackColor: accentColor,
    previewXP,
  });

  const progressPercent  = Math.min((currentXP / nextLevelXP) * 100, 100);
  // The projected bar is a live, ticking in-session estimate (updates every 10s
  // while a session runs) — it stays a plain static width, never animated, since
  // a fire-once fill animation would just replay on every tick instead of reading
  // as a real progress event. Only the real, completed fill below animates.
  const projectedPercent = previewXP > 0
    ? Math.min(((currentXP + previewXP) / nextLevelXP) * 100, 100)
    : 0;

  const reduceMotion  = useReducedMotion();
  const fillAnimation = useRef(new Animated.Value(progressPercent)).current;
  const mounted       = useRef(false);

  // Mirrors StatHUD's XP bar: skip the first run so the card opens already in
  // place, then fill toward the new value only when this skill's XP actually
  // changes (a session completing), not on every Dashboard poll/refetch.
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    if (reduceMotion) { fillAnimation.setValue(progressPercent); return; }
    Animated.timing(fillAnimation, {
      toValue:         progressPercent,
      duration:        550,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progressPercent]);

  const fillWidth = fillAnimation.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"] });
  const mark      = look.isPrestiged ? prestigeMarkFor(look.prestigeLevel) : null;

  const name = (color) => (
    <Text style={[styles.skillName, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.15}>
      {skillName}
    </Text>
  );

  // A ready skill is one button, filled edge to edge. Resolve and Recovery have colours that
  // read as this app's error red and ELITE gold, so theirs takes the theme accent.
  if (look.isReady) {
    const readyFill = prestigeButtonColor(look.color, accentColor);
    const prestigeBefore = look.isPrestiged ? ` Prestige ${look.prestigeLevel}.` : "";
    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: readyFill, borderColor: SKILL_CARD.readyBorder }]}
        onPress={() => onPrestige(skill.skill_name)}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`Prestige ${skillName}`}
        accessibilityHint={`Level 99.${prestigeBefore} Opens a confirmation. ${skillName} goes back to level 1 and gains a permanent XP bonus.`}
      >
        <IconTile skillName={skillName} look={look} readyFill={readyFill} />
        <View style={styles.textBlock}>
          {name(COLORS.onAccent)}
          <View style={styles.levelRow}>
            <Text style={[styles.levelText, { color: COLORS.onAccent }]} numberOfLines={1}>
              LVL <Text style={[styles.levelNumber, { color: COLORS.onAccent }]}>{currentLevel}</Text>
            </Text>
            {mark && (
              <View style={styles.markChip}>
                <Text style={styles.prestigeMark} numberOfLines={1}>{mark}</Text>
              </View>
            )}
          </View>
          <View style={styles.prestigeLine}>
            <Text style={styles.prestigeLabel} maxFontSizeMultiplier={1.15}>Prestige</Text>
            <Ionicons name="chevron-forward" size={13} color={COLORS.onAccent} />
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  const surface = popupCardColor(accentColor);
  const prestigeSpoken = look.isPrestiged ? `, prestige ${look.prestigeLevel}` : "";
  const summary = look.isUntrained
    ? `${skillName}, level ${currentLevel}, not trained yet`
    : `${skillName}, level ${currentLevel}${prestigeSpoken}, ${Math.round(progressPercent)} percent to the next level`;

  return (
    <View
      style={[styles.card, {
        backgroundColor: homeSurface(look.isUntrained ? surface : tintOnto(surface, look.color, HOME_SURFACE.skillTint)),
        borderColor:     HOME_SURFACE.border,
      }]}
      accessible
      accessibilityLabel={summary}
    >
      <IconTile skillName={skillName} look={look} />
      <View style={styles.textBlock}>
        {name(COLORS.white)}
        <View style={styles.levelRow}>
          <Text style={styles.levelText} numberOfLines={1}>
            LVL <Text style={styles.levelNumber}>{currentLevel}</Text>
          </Text>
          {mark && (
            <View style={styles.markSeat}>
              <Text style={styles.prestigeMark} numberOfLines={1}>{mark}</Text>
            </View>
          )}
        </View>
        <View style={[styles.progressTrack, look.isUntrained ? styles.emptyTrack : styles.filledTrack]}>
          {projectedPercent > progressPercent && (
            <View style={[styles.progressProjected, { width: `${projectedPercent}%` }]} />
          )}
          <Animated.View style={[styles.progressFill, { width: fillWidth, backgroundColor: look.color }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width:         "48.5%",
    minHeight:     SKILL_CARD.minHeight,
    flexDirection: "row",
    alignItems:    "center",
    gap:           10,
    padding:       10,
    borderRadius:  HOME_SURFACE.radius,
    borderWidth:   1,
  },
  tile: {
    width:          SKILL_CARD.tile,
    height:         SKILL_CARD.tile,
    borderRadius:   12,
    alignItems:     "center",
    justifyContent: "center",
  },
  solidTile:    { borderWidth: 1.5, borderColor: COLORS.onAccent },
  hollowTile:   { borderWidth: 1.5, backgroundColor: HOME_SURFACE.seat },
  prestigeRing: { borderRadius: 14, borderWidth: 2, borderColor: COLORS.gold, backgroundColor: HOME_SURFACE.seat },
  ringedTile:   { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },

  textBlock:   { flex: 1, minWidth: 0 },
  skillName:   { fontFamily: FONTS.bold, fontSize: 13, lineHeight: 15 },
  levelRow:    { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 3 },
  levelText:   { flexShrink: 1, fontFamily: FONTS.mono, fontSize: 12, lineHeight: 15, color: COLORS.white },
  levelNumber: { fontFamily: FONTS.monoBold, color: COLORS.white },
  // The level number resets on Prestige, this doesn't, so the achievement never reads as erased.
  markSeat:     { marginLeft: 6, flexShrink: 0, borderRadius: 7, paddingRight: 6, backgroundColor: HOME_SURFACE.seat },
  prestigeMark: { marginLeft: 6, flexShrink: 0, fontFamily: FONTS.monoBold, fontSize: 12, lineHeight: 15, color: COLORS.gold },
  // Gold needs a dark ground, which a filled card is not.
  markChip: { borderRadius: 7, paddingRight: 6, backgroundColor: COLORS.onAccent },

  prestigeLine:  { flexDirection: "row", alignItems: "center", gap: 2 },
  prestigeLabel: { color: COLORS.onAccent, fontFamily: FONTS.black, fontSize: 14, lineHeight: 18 },

  progressTrack:     { height: 6, marginTop: 6, borderRadius: 3, overflow: "hidden" },
  filledTrack:       { backgroundColor: HOME_SURFACE.seat },
  emptyTrack:        { borderWidth: 1, borderColor: SKILL_CARD.emptyTrackLine, backgroundColor: HOME_SURFACE.seat },
  progressFill:      { height: "100%", borderRadius: 3 },
  progressProjected: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.4)" },
});
