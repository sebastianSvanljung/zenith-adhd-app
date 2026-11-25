import React from "react";
import { Ionicons } from "@expo/vector-icons";
import Glyph from "./Glyph";
import { SKILLS } from "../constants/skills";

// A skill's glyph is stored under its display name ("Logic Flow"); callers pass the name in
// any case ("LOGIC FLOW"), so look it up by the upper-case form.
const GLYPH_NAME_BY_SKILL = Object.fromEntries(SKILLS.map(skillName => [skillName.toUpperCase(), skillName]));

// The icon for a skill, in whatever color the caller passes. One component so every screen
// that names a skill shows the same drawing. A skill with no glyph (or no skill at all)
// gets a plain ring, never a blank.
/** @param {{ skill?: string | null, size?: number, color: string, style?: import("react-native").StyleProp<import("react-native").ViewStyle> }} props */
export default function SkillIcon({ skill, size = 14, color, style }) {
  const glyphName = GLYPH_NAME_BY_SKILL[(skill || "").toUpperCase()];
  if (glyphName) return <Glyph name={glyphName} size={size} color={color} style={style} />;

  return <Ionicons name="ellipse-outline" size={size} color={color} style={/** @type {import("react-native").StyleProp<import("react-native").TextStyle>} */ (style)} />;
}
