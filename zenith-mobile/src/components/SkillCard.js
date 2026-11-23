import React, { useEffect, useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import SkillIcon from "./SkillIcon";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";
import { skillCardLook, prestigeButtonColor, boostEndLabel } from "../utils/skillCardLook";
import { toRoman } from "../utils/toRoman";

// What the card looks like (border, tint, dimmed or not, the skill's color) is decided
// in utils/skillCardLook.js; this only paints it. The skill's own color goes on the
// icon and the bar so twelve cards can be told apart at a glance. The theme accent stays
// on the level chip, so a bought theme still shows on Home.
export default function SkillCard({ skill, onPrestige, previewXP = 0, accentColor = "#22d3ee" }) {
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
  // A couple of skills' own colors read as this app's error-red or ELITE-gold
  // (Resolve, Recovery) — the Prestige button falls back to the theme accent
  // for just those, so it never looks broken or paywalled. Everything else on
  // the card (icon, progress bar) keeps using look.color directly.
  const prestigeColor = prestigeButtonColor(look.color, accentColor);
  const canPrestige   = look.isReady;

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

  return (
    <View style={[
      skillCardStyles.card,
      { borderColor: look.borderColor, borderWidth: look.borderWidth, backgroundColor: look.backgroundColor },
    ]}>

      <View style={skillCardStyles.headerRow}>
        {/* Only the tile is dimmed on an untrained skill, never the name, so the text
            keeps its contrast. */}
        <View style={[skillCardStyles.iconTile, { backgroundColor: look.isReady ? look.color : look.color + "26", opacity: look.iconOpacity }]}>
          <SkillIcon skill={skill.skill_name} size={18} color={look.isReady ? COLORS.onAccent : look.color} />
        </View>
        <Text style={skillCardStyles.skillName} numberOfLines={1}>{displayName}</Text>
      </View>

      <View style={skillCardStyles.levelRow}>
        <View style={skillCardStyles.levelBadge}>
          <Text style={[skillCardStyles.levelText, { color: accentColor }]}>LVL {currentLevel}</Text>
        </View>
        {look.isPrestiged && (
          <View
            style={skillCardStyles.prestigeBadge}
            accessible
            accessibilityLabel={`Prestige ${prestigeLevel}`}
          >
            <Text style={skillCardStyles.prestigeBadgeText} numberOfLines={1}>{toRoman(prestigeLevel)}</Text>
          </View>
        )}
      </View>

      {look.boostEndsAt && (
        <View style={skillCardStyles.boostPill} accessible accessibilityLabel={`Double XP ${boostEndLabel(look.boostEndsAt, Date.now())}`}>
          <Ionicons name="flash" size={12} color={look.color} />
          <Text style={skillCardStyles.boostText} numberOfLines={1}>2x XP {boostEndLabel(look.boostEndsAt, Date.now())}</Text>
        </View>
      )}

      {canPrestige ? (
        <TouchableOpacity
          style={[skillCardStyles.prestigeButton, { backgroundColor: prestigeColor }]}
          onPress={() => onPrestige(skill.skill_name)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`Prestige ${skill.skill_name}`}
          accessibilityHint={`Opens a confirmation. ${skill.skill_name} goes back to level 1, and you get Double XP for 24 hours, a stacking XP bonus and Red Zone immunity for ${skill.skill_name}.`}
        >
          <Text style={skillCardStyles.prestigeButtonLabel}>Prestige</Text>
          <Ionicons name="arrow-up-circle" size={18} color={COLORS.onAccent} />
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
    width:             "48.5%",
    borderWidth:       1,
    borderRadius:      RADIUS.medium,
    paddingVertical:   10,
    paddingHorizontal: 10,
    minHeight:         84,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 6 },
  iconTile:  { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },

  levelRow:      { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 6, overflow: "hidden" },
  levelBadge:    { backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, flexShrink: 0 },
  levelText:     { fontFamily: FONTS.bold, fontSize: 10, fontWeight: "700", letterSpacing: 0.5 },
  // Persists next to the level badge at every prestige count, uncapped — the
  // level number resets on Prestige, this doesn't, so the achievement never
  // reads as erased.
  // Gold text straight on the translucent card measured 1.91:1 on the worst sky, so the mark
  // sits on its own dark pill, where it measures 5.3:1.
  prestigeBadge:     { height: 20, paddingHorizontal: 8, borderRadius: 10, justifyContent: "center", backgroundColor: SURFACE.readable, borderWidth: 1, borderColor: "rgba(251,191,36,0.6)", flexShrink: 1 },
  prestigeBadgeText: { color: COLORS.gold, fontSize: 12, fontFamily: FONTS.monoBold },
  boostPill:         { height: 20, flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingHorizontal: 8, borderRadius: 10, marginBottom: 6, backgroundColor: SURFACE.readable },
  boostText:         { color: COLORS.white, fontSize: 11, fontFamily: FONTS.mono },

  skillName:  { flex: 1, fontFamily: FONTS.bold, fontSize: 12, fontWeight: "700", color: "rgba(255,255,255,0.92)", letterSpacing: -0.1 },

  progressTrack:     { height: 4, backgroundColor: "rgba(255,255,255,0.07)", borderRadius: 20, overflow: "hidden", marginTop: 2 },
  progressFill:      { height: "100%", borderRadius: 20 },
  progressProjected: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.18)" },

  // The background is set per skill at the call site: the skill's own color, or the theme's
  // accent for the two skills whose color reads as the error red or the ELITE gold. A solid
  // fill with dark text, the same as every other solid button in the app. It has no glow and
  // no motion: it can sit on the Dashboard for days, and the lit tile and the colored border
  // already make a ready card stand out.
  prestigeButton: {
    marginTop:         10,
    height:            44,
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "center",
    gap:               6,
    borderRadius:      RADIUS.medium,
    paddingHorizontal: 10,
  },
  prestigeButtonLabel: { color: COLORS.onAccent, fontFamily: FONTS.black, fontSize: 14 },
});
