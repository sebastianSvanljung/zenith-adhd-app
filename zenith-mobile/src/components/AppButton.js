import React from "react";
import { Pressable, Text, ActivityIndicator, StyleSheet } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS } from "../constants/layout";

/**
 * The buttons every pop-up uses.
 *   primary    one per card: a solid fill in the person's accent, 52 tall
 *   secondary  an outline, 44 tall
 *   quiet      text only, with a 44 tall touch area
 *
 * @param {{
 *   label: string,
 *   onPress?: () => void,
 *   variant?: "primary" | "secondary" | "quiet",
 *   loading?: boolean,
 *   disabled?: boolean,
 *   accessibilityLabel?: string,
 *   accessibilityHint?: string,
 *   style?: import("react-native").StyleProp<import("react-native").ViewStyle>,
 * }} props
 */
export default function AppButton({ label, onPress, variant = "primary", loading = false, disabled = false, accessibilityLabel, accessibilityHint, style }) {
  const { accentColor } = useTheme() || {};
  const isPrimary = variant === "primary";

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        variant === "primary"   && [styles.primary, { backgroundColor: accentColor ?? COLORS.accent }],
        variant === "secondary" && styles.secondary,
        variant === "quiet"     && styles.quiet,
        pressed && styles.pressed,
        (disabled || loading) && styles.disabled,
        style,
      ]}
    >
      {loading
        ? <ActivityIndicator color={isPrimary ? COLORS.onAccent : COLORS.white} />
        : <Text style={[styles.label, isPrimary ? styles.primaryLabel : variant === "secondary" ? styles.secondaryLabel : styles.quietLabel]} maxFontSizeMultiplier={1.2}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base:      { alignItems: "center", justifyContent: "center" },
  primary:   { height: 52, borderRadius: RADIUS.medium, alignSelf: "stretch" },
  secondary: { height: 44, borderRadius: RADIUS.medium, alignSelf: "stretch", borderWidth: 1, borderColor: "rgba(255,255,255,0.5)" },
  quiet:     { height: 44, paddingHorizontal: 12 },
  pressed:   { opacity: 0.85 },
  disabled:  { opacity: 0.5 },
  label:     { fontFamily: FONTS.black },
  primaryLabel:   { color: COLORS.onAccent, fontSize: 15 },
  secondaryLabel: { color: "rgba(255,255,255,0.9)", fontSize: 14, fontFamily: FONTS.semiBold },
  quietLabel:     { color: COLORS.textSoft, fontSize: 14, fontFamily: FONTS.semiBold },
});
