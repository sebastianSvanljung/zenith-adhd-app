import React, { useEffect, useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from "react-native";
import SkillIcon from "./SkillIcon";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";
import { skillCardLook, prestigeButtonColor } from "../utils/skillCardLook";
import { toRoman } from "../utils/toRoman";

// What the card looks like (border, dimmed or not, the skill's color) is decided in
// utils/skillCardLook.js; this only paints it. The skill's own color goes on the glyph
// and the bar so twelve cards can be told apart at a glance. Every card sits on the same
// dark surface because that is what keeps white text readable on every sky.
export default function SkillCard({ skill, onPrestige, previewXP = 0, accentColor = COLORS.accent }) {
  const currentLevel     = skill.current_level ?? 0;
  const currentXP        = skill.current_xp ?? 0;
  const nextLevelXP      = Math.max(skill.next_level_xp ?? 100, 1);
  const prestigeLevel    = skill.prestige_level ?? 0;
  const displayName      = (skill.skill_name || "").toUpperCase();

  const look = skillCardLook({
    skill,
    skillColor:    SKILL_COLORS[displayName],
    fallbackColor: accentColor,
    previewXP,
  });
  // Resolve and Recovery have colors that read as this app's error red and ELITE gold,
  // so their Prestige button uses the theme accent instead. Everything else on the card
  // keeps look.color.
  const prestigeColor = prestigeButtonColor(look.color, accentColor);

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

  // A screen reader hears the skill, its level and prestige count in digits (it may spell
  // "II" as two letters), and how far along the bar is. On a ready card the button is its
  // own stop, so only the header is grouped.
  const summary = `${skill.skill_name}, level ${currentLevel}${look.isPrestiged ? `, prestige ${prestigeLevel}` : ""}`;
  const groupProps = look.isReady
    ? {}
    : { accessible: true, accessibilityLabel: `${summary}, ${Math.round(progressPercent)} percent to the next level` };
  const headerProps = look.isReady
    ? { accessible: true, accessibilityLabel: `${summary}, ready to prestige` }
    : {};

  return (
    <View
      style={[skillCardStyles.card, { borderColor: look.borderColor, borderWidth: look.borderWidth }]}
      {...groupProps}
    >
      <View style={skillCardStyles.headerRow} {...headerProps}>
        {/* Only the glyph is dimmed on an untrained skill, never the name, so the text
            keeps its contrast. The lit tile belongs to the ready state alone. */}
        <View style={[
          skillCardStyles.glyphSlot,
          look.isReady && { backgroundColor: look.color, borderRadius: 9 },
          { opacity: look.iconOpacity },
        ]}>
          <SkillIcon skill={skill.skill_name} size={look.isReady ? 18 : 22} color={look.isReady ? COLORS.onAccent : look.color} />
        </View>

        <View style={skillCardStyles.textBlock}>
          <Text
            style={skillCardStyles.skillName}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            maxFontSizeMultiplier={1.15}
          >
            {displayName}
          </Text>
          <View style={skillCardStyles.levelRow}>
            <Text style={skillCardStyles.levelText} numberOfLines={1}>
              LVL <Text style={skillCardStyles.levelNumber}>{currentLevel}</Text>
            </Text>
            {look.isPrestiged && (
              <Text style={skillCardStyles.prestigeMark} numberOfLines={1}>{toRoman(prestigeLevel)}</Text>
            )}
          </View>
        </View>
      </View>

      {look.isReady ? (
        <TouchableOpacity
          style={[skillCardStyles.prestigeButton, { backgroundColor: prestigeColor }]}
          onPress={() => onPrestige(skill.skill_name)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`Prestige ${skill.skill_name}`}
          accessibilityHint={`Opens a confirmation. ${skill.skill_name} goes back to level 1 and gains a permanent XP bonus.`}
        >
          <Text style={skillCardStyles.prestigeButtonLabel}>Prestige</Text>
        </TouchableOpacity>
      ) : (
        <View style={skillCardStyles.progressTrack}>
          {projectedPercent > progressPercent && (
            <View style={[skillCardStyles.progressProjected, { width: `${projectedPercent}%` }]} />
          )}
          <Animated.View style={[
            skillCardStyles.progressFill,
            { width: fillWidth, backgroundColor: look.color },
          ]} />
        </View>
      )}
    </View>
  );
}

const skillCardStyles = StyleSheet.create({
  card: {
    width:           "48.5%",
    borderRadius:    RADIUS.medium,
    padding:         10,
    backgroundColor: SURFACE.ceremony,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10, height: 30 },
  glyphSlot: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  textBlock: { flex: 1, minWidth: 0 },

  skillName:   { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 15, color: COLORS.white, letterSpacing: 0.2 },
  levelRow:    { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 15 },
  levelText:   { flexShrink: 1, fontFamily: FONTS.mono, fontSize: 12, lineHeight: 15, color: COLORS.textSoft },
  levelNumber: { fontFamily: FONTS.monoBold, color: COLORS.white },
  // The level number resets on Prestige, this doesn't, so the achievement never reads as erased.
  prestigeMark: { marginLeft: 6, flexShrink: 0, fontFamily: FONTS.monoBold, fontSize: 12, lineHeight: 15, color: COLORS.gold },

  progressTrack: {
    height:          5,
    marginTop:       9,
    borderRadius:    3,
    overflow:        "hidden",
    backgroundColor: "rgba(0,0,0,0.35)",
    borderWidth:     StyleSheet.hairlineWidth,
    borderColor:     SURFACE.divider,
  },
  progressFill:      { height: "100%", borderRadius: 3 },
  progressProjected: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.18)" },

  // The background is set per skill at the call site: the skill's own color, or the theme's
  // accent for the two skills whose color reads as the error red or the ELITE gold. A solid
  // fill with dark text, the same as every other solid button in the app. It has no glow and
  // no motion: it can sit on the Dashboard for days, and the lit tile and the colored border
  // already make a ready card stand out.
  prestigeButton: {
    marginTop:         10,
    height:            44,
    alignItems:        "center",
    justifyContent:    "center",
    borderRadius:      RADIUS.medium,
    paddingHorizontal: 10,
  },
  prestigeButtonLabel: { color: COLORS.onAccent, fontFamily: FONTS.black, fontSize: 14 },
});
