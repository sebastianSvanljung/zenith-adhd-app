import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal, View, Text, Pressable, ScrollView, ActivityIndicator, Animated, Easing,
  StyleSheet, useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";
import { CREDITS_ICON } from "../constants/currency";
import { prestigePerks } from "../utils/prestigePerks";
import { tintOnto } from "../utils/tintOnto";
import { useReducedMotionResolved } from "../hooks/useReducedMotion";
import SkillIcon from "./SkillIcon";
import LitDisc from "./LitDisc";

export const HOLD_MS     = 900;
const RELEASE_MS         = 150;
const HINT_VISIBLE_MS    = 1500;
const FADE_MS            = 200;
const SHEET_RISE         = 24;
const MAX_HEIGHT_SHARE   = 0.88;
const SHEET_TINT         = 0.14;
const DISC_FOOTPRINT     = 64;
const DISC_NUMERAL       = 28;
const FILL_DARKEN        = 0.35;

/**
 * The step before a prestige: what resets, what is gained, and a button that has to be
 * held to confirm. It is a bottom sheet, so one thumb can reach it and the Dashboard
 * stays visible above it. Confirming runs `onConfirm`, which answers { ok, message?, close? }:
 * on ok the sheet fades away, otherwise it stays and shows the message.
 *
 * @param {{
 *   skill: { skill_name: string, prestige_level?: number },
 *   color: string,
 *   buttonColor: string,
 *   hasEverPrestiged: boolean,
 *   onConfirm: () => Promise<{ ok: boolean, message?: string, close?: boolean }>,
 *   onClose: () => void,
 * }} props
 */
export default function PrestigeSheet({ skill, color, buttonColor, hasEverPrestiged, onConfirm, onClose }) {
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotionResolved();
  const prestigeLevelBefore = skill.prestige_level ?? 0;
  const perks = useMemo(
    () => prestigePerks({ skillName: skill.skill_name, prestigeLevelBefore, hasEverPrestiged }),
    [skill.skill_name, prestigeLevelBefore, hasEverPrestiged],
  );

  const [phase, setPhase]     = useState("ready");   // "ready" | "holding" | "working"
  const [error, setError]     = useState(null);
  const [showHint, setShowHint] = useState(false);

  const overlay = useRef(new Animated.Value(0)).current;
  const sheet   = useRef(new Animated.Value(0)).current;
  const fill    = useRef(new Animated.Value(0)).current;

  const holdTimer      = useRef(null);
  const tickTimer      = useRef(null);
  const hintTimer      = useRef(null);
  const confirmed      = useRef(false);
  const closing        = useRef(false);

  useEffect(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    return () => {
      clearTimeout(holdTimer.current);
      clearTimeout(tickTimer.current);
      clearTimeout(hintTimer.current);
    };
  }, []);

  // With Reduce Motion on, the sheet is simply there: no rise and no fade. The hold fill
  // stays, because it is progress and not decoration.
  useEffect(() => {
    if (reduceMotion === null) return undefined;
    if (reduceMotion) {
      overlay.setValue(1);
      sheet.setValue(1);
      return undefined;
    }
    const entrance = Animated.parallel([
      Animated.timing(overlay, { toValue: 1, duration: FADE_MS, useNativeDriver: true }),
      Animated.timing(sheet,   { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [reduceMotion]);

  function fadeOutThenClose() {
    if (closing.current) return;
    closing.current = true;
    if (reduceMotion) {
      onClose();
      return;
    }
    Animated.parallel([
      Animated.timing(overlay, { toValue: 0, duration: FADE_MS, useNativeDriver: true }),
      Animated.timing(sheet,   { toValue: 0, duration: FADE_MS, useNativeDriver: true }),
    ]).start(() => onClose());
  }

  function requestClose() {
    if (phase === "working") return;
    fadeOutThenClose();
  }

  async function confirmNow() {
    if (confirmed.current || closing.current) return;
    confirmed.current = true;
    clearTimeout(holdTimer.current);
    clearTimeout(tickTimer.current);
    fill.setValue(1);
    setPhase("working");
    setError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const result = await onConfirm();
    if (result.ok || result.close) {
      fadeOutThenClose();
      return;
    }

    confirmed.current = false;
    fill.setValue(0);
    setPhase("ready");
    setError(result.message ?? "That did not go through. Try again");
  }

  function startHold() {
    if (confirmed.current || closing.current) return;
    setError(null);
    setShowHint(false);
    clearTimeout(hintTimer.current);
    setPhase("holding");
    Animated.timing(fill, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: true }).start();
    tickTimer.current = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), HOLD_MS / 2);
    holdTimer.current = setTimeout(confirmNow, HOLD_MS);
  }

  function releaseHold() {
    if (confirmed.current) return;
    clearTimeout(holdTimer.current);
    clearTimeout(tickTimer.current);
    setPhase("ready");
    Animated.timing(fill, { toValue: 0, duration: RELEASE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    setShowHint(true);
    hintTimer.current = setTimeout(() => setShowHint(false), HINT_VISIBLE_MS);
  }

  const sheetColor = tintOnto(COLORS.surface, color, SHEET_TINT);
  const fillColor  = tintOnto(buttonColor, COLORS.bg, FILL_DARKEN);
  let label = "Hold to prestige";
  if (phase === "holding") label = "Keep holding";
  else if (showHint)       label = "Hold a little longer";

  return (
    <Modal transparent animationType="none" visible onRequestClose={requestClose}>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={requestClose} accessible={false} testID="prestige-sheet-scrim">
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlay, opacity: overlay }]} />
        </Pressable>

        <Animated.View
          accessibilityViewIsModal
          style={[styles.sheet, {
            maxHeight:       windowHeight * MAX_HEIGHT_SHARE,
            backgroundColor: sheetColor,
            opacity:         sheet,
            transform:       [{ translateY: sheet.interpolate({ inputRange: [0, 1], outputRange: [SHEET_RISE, 0] }) }],
          }]}
        >
          <View style={styles.grabber} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />

          <View style={styles.header}>
            <View style={[styles.tile, { backgroundColor: color }]}>
              <SkillIcon skill={skill.skill_name} size={24} color={COLORS.onAccent} />
            </View>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={2} maxFontSizeMultiplier={1.2}>Prestige {perks.skill}?</Text>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.change} accessible accessibilityLabel={`Level 99 now. Level 1 after. This will be prestige ${prestigeLevelBefore + 1}.`}>
              <View style={styles.changeColumn}>
                <LitDisc size={DISC_FOOTPRINT} color={color}>
                  <Text style={styles.discNumeral}>99</Text>
                </LitDisc>
              </View>
              <View style={styles.changeMiddle}>
                <Ionicons name="arrow-forward" size={20} color={COLORS.textSoft} />
                <Text style={styles.earned}>Prestige {perks.numeral}</Text>
              </View>
              <View style={styles.changeColumn}>
                <LitDisc size={DISC_FOOTPRINT} color={color}>
                  <Text style={styles.discNumeral}>1</Text>
                </LitDisc>
              </View>
            </View>

            <Text style={styles.body} maxFontSizeMultiplier={1.2}>
              {perks.skill} goes back to level 1. Everything else stays: your rank, credits, streak, other skills and every achievement.
            </Text>

            <Text style={[styles.heading, styles.headingSpaced]}>What you get</Text>
            {perks.rows.map(row => (
              <View key={row.key} style={styles.perkRow} accessible accessibilityLabel={`${row.line}. ${row.detail}`}>
                <View style={styles.perkIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  {row.icon
                    ? <Ionicons name={/** @type {import("../types").IoniconName} */ (row.icon)} size={20} color={COLORS.white} />
                    : <Text style={styles.creditsGlyph}>{CREDITS_ICON}</Text>}
                </View>
                <View style={styles.perkText}>
                  <Text style={styles.perkLine} maxFontSizeMultiplier={1.2}>{row.line}</Text>
                  <Text style={styles.perkDetail} maxFontSizeMultiplier={1.2}>{row.detail}</Text>
                </View>
              </View>
            ))}
          </ScrollView>

          <View style={styles.buttons}>
            {error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}

            <Pressable
              style={[styles.primary, { backgroundColor: buttonColor }]}
              onPressIn={startHold}
              onPressOut={releaseHold}
              disabled={phase === "working"}
              accessibilityRole="button"
              accessibilityLabel={`Prestige ${perks.skill}`}
              accessibilityHint="Press and hold, or double tap"
              accessibilityActions={[{ name: "activate", label: "Prestige now" }]}
              onAccessibilityAction={() => confirmNow()}
              testID="prestige-hold-button"
            >
              <Animated.View
                pointerEvents="none"
                style={[styles.fill, { backgroundColor: fillColor, transform: [{ scaleX: fill }] }]}
              />
              {phase === "working" ? (
                <View style={styles.working}>
                  <ActivityIndicator color={COLORS.onAccent} />
                  <Text style={styles.primaryLabel}>Prestiging</Text>
                </View>
              ) : (
                <Text style={styles.primaryLabel} maxFontSizeMultiplier={1.2}>{label}</Text>
              )}
            </Pressable>

            <Pressable style={styles.ghost} onPress={requestClose} accessibilityRole="button" accessibilityLabel="Not yet">
              <Text style={styles.ghostLabel}>Not yet</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius:  20,
    borderTopRightRadius: 20,
    borderTopWidth:       1,
    borderColor:          "rgba(255,255,255,0.12)",
    paddingHorizontal:    20,
    paddingBottom:        34,
  },
  grabber: {
    alignSelf:       "center",
    width:           36,
    height:          4,
    marginTop:       8,
    marginBottom:    12,
    borderRadius:    2,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  header:     { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 14 },
  tile:       { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title:      { flex: 1, color: COLORS.white, fontSize: 22, fontFamily: FONTS.black },

  scroll:        { flexShrink: 1 },
  scrollContent: { paddingBottom: 8 },

  change:       { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14, marginBottom: 20 },
  changeColumn: { alignItems: "center" },
  changeMiddle: { alignItems: "center", gap: 4 },
  discNumeral:  { color: COLORS.onAccent, fontSize: DISC_NUMERAL, fontFamily: FONTS.monoBold },
  earned:       { color: COLORS.gold, fontSize: 12, fontFamily: FONTS.monoBold },

  heading:       { color: COLORS.white, fontSize: 15, fontFamily: FONTS.semiBold, marginBottom: 6 },
  headingSpaced: { marginTop: 24 },
  body:          { color: COLORS.textSoft, fontSize: 14, lineHeight: 20, fontFamily: FONTS.regular },

  perkRow:      { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12 },
  perkIcon:     { width: 24, alignItems: "center" },
  creditsGlyph: { color: COLORS.gold, fontSize: 18, fontFamily: FONTS.monoBold },
  perkText:     { flex: 1, gap: 1 },
  perkLine:     { color: COLORS.white, fontSize: 14, fontFamily: FONTS.semiBold },
  perkDetail:   { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.mono },

  buttons: { gap: 6, paddingTop: 10 },
  error:   { color: COLORS.dangerText, fontSize: 13, fontFamily: FONTS.semiBold, textAlign: "center" },
  primary: {
    height:         52,
    borderRadius:   RADIUS.medium,
    overflow:       "hidden",
    alignItems:     "center",
    justifyContent: "center",
  },
  fill: {
    position:        "absolute",
    top:             0,
    left:            0,
    right:           0,
    bottom:          0,
    transformOrigin: "0% 50%",
  },
  primaryLabel: { color: COLORS.onAccent, fontSize: 15, fontFamily: FONTS.black },
  working:      { flexDirection: "row", alignItems: "center", gap: 10 },
  ghost: {
    height:         44,
    borderRadius:   RADIUS.medium,
    borderWidth:    1,
    borderColor:    "rgba(255,255,255,0.5)",
    alignItems:     "center",
    justifyContent: "center",
  },
  ghostLabel: { color: "rgba(255,255,255,0.9)", fontSize: 14, fontFamily: FONTS.semiBold },
});
