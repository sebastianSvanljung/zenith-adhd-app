import React from "react";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { SKILL_ICONS } from "../constants/skills";

const FALLBACK_ICON = { family: "ionicons", name: "ellipse-outline" };

// The vector icon for a skill, in whatever color the caller passes. One
// component so every screen that names a skill shows the same icon, taken from
// the SKILL_ICONS map. A skill with no icon (or no skill at all) gets a plain
// ring, never a blank.
/** @param {{ skill?: string | null, size?: number, color: string, style?: import("react-native").StyleProp<import("react-native").TextStyle> }} props */
export default function SkillIcon({ skill, size = 14, color, style }) {
  const icon = SKILL_ICONS[(skill || "").toUpperCase()] ?? FALLBACK_ICON;

  if (icon.family === "material") {
    return (
      <MaterialCommunityIcons
        name={/** @type {React.ComponentProps<typeof MaterialCommunityIcons>["name"]} */ (icon.name)}
        size={size}
        color={color}
        style={style}
      />
    );
  }
  return (
    <Ionicons
      name={/** @type {import("../types").IoniconName} */ (icon.name)}
      size={size}
      color={color}
      style={style}
    />
  );
}
