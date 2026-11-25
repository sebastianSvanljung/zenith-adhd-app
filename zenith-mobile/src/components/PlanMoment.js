import React, { useEffect, useRef } from "react";
import { View, Text, ScrollView, SafeAreaView, Animated, Easing, AccessibilityInfo, StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import AuroraBands from "./AuroraBands";
import SoftGlow from "./SoftGlow";
import LaunchMark, { LAUNCH_MARK_WIDTH, LAUNCH_MARK_HEIGHT } from "./LaunchMark";
import PopupCard, { popupCardColor } from "./PopupCard";
import AppButton from "./AppButton";
import Glyph from "./Glyph";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotionResolved } from "../hooks/useReducedMotion";
import { useAfterSystemDialog } from "../hooks/useAfterSystemDialog";
import { planCardContent } from "../utils/planCard";
import { tintOnto } from "../utils/tintOnto";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";

const COMPACT_BELOW_HEIGHT = 700;
const HALO_SIZE            = 220;
const UNFILLED_T           = "rgba(255,255,255,0.18)";

const AURORA_MS        = 900;
const AURORA_RISE      = 120;
const AURORA_REST_SHARE = -0.08;
const FILL_DELAY_MS    = 100;
const FILL_MS          = 640;
const POP_AT_MS        = 740;
const POP_SCALE        = 1.12;
const HALO_MS          = 520;
const TILES_AT_MS      = 800;
const TILE_STAGGER_MS  = 80;
const TILE_SCALE       = 1.14;
const LEAVE_MS         = 150;

/**
 * The card for a plan just bought or restored. It is complete and readable in its first frame;
 * only the decoration moves, once: the aurora rises, the T fills with the plan's colour, pops,
 * and the perks' glyphs tick on. A restore, and Reduce Motion, show it already finished.
 *
 * @param {{ content: ReturnType<typeof planCardContent>, onDismiss: () => void, onStart?: () => void }} props
 */
export function PlanMomentView({ content, onDismiss, onStart }) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { accentColor } = useTheme() || {};
  const reduceMotion = useReducedMotionResolved();
  const isCompact  = windowHeight < COMPACT_BELOW_HEIGHT;
  const accent     = accentColor ?? COLORS.accent;
  const planColour = content.role === "ELITE" ? COLORS.gold : accent;
  const tileColour = tintOnto(popupCardColor(accent), planColour, 0.14);

  const aurora = useRef(new Animated.Value(0)).current;
  const fill   = useRef(new Animated.Value(0)).current;
  const pop    = useRef(new Animated.Value(1)).current;
  const halo   = useRef(new Animated.Value(0)).current;
  const tiles  = useRef(content.rows.map(() => new Animated.Value(1))).current;
  const exit   = useRef(new Animated.Value(1)).current;
  const leaving = useRef(false);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(
      [content.title, ...content.rows.map(row => [row.name, row.detail].filter(Boolean).join(", "))].join(". "),
    );
  }, []);

  useEffect(() => {
    if (content.still || reduceMotion === true) {
      aurora.setValue(1);
      fill.setValue(1);
      halo.setValue(1);
      return undefined;
    }
    if (reduceMotion === null) return undefined;

    const out = Easing.out(Easing.cubic);
    const moment = Animated.parallel([
      Animated.timing(aurora, { toValue: 1, duration: AURORA_MS, easing: out, useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(FILL_DELAY_MS),
        Animated.timing(fill, { toValue: 1, duration: FILL_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(POP_AT_MS),
        Animated.timing(pop, { toValue: POP_SCALE, duration: 90, easing: out, useNativeDriver: true }),
        Animated.spring(pop, { toValue: 1, tension: 90, friction: 7, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.delay(POP_AT_MS),
        Animated.timing(halo, { toValue: 1, duration: HALO_MS, easing: out, useNativeDriver: true }),
      ]),
      ...tiles.map((tile, index) => Animated.sequence([
        // The last two rows tick on together.
        Animated.delay(TILES_AT_MS + Math.min(index, 3) * TILE_STAGGER_MS),
        Animated.timing(tile, { toValue: TILE_SCALE, duration: 120, easing: out, useNativeDriver: true }),
        Animated.timing(tile, { toValue: 1, duration: 160, easing: out, useNativeDriver: true }),
      ])),
    ]);
    moment.start();
    return () => moment.stop();
  }, [reduceMotion]);

  /** @param {string} action */
  const leave = (action) => {
    if (leaving.current) return;
    leaving.current = true;
    if (action === "start") onStart?.();
    if (reduceMotion) {
      onDismiss();
      return;
    }
    Animated.timing(exit, { toValue: 0, duration: LEAVE_MS, useNativeDriver: true }).start(() => onDismiss());
  };

  const auroraRest = AURORA_REST_SHARE * windowHeight;

  return (
    // Tapping the dimmed area does nothing, so a stray tap cannot throw the confirmation away.
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: exit }]} accessibilityViewIsModal onAccessibilityEscape={() => leave("close")} testID="plan-moment">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlay }]} />
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, { opacity: aurora, transform: [{ translateY: aurora.interpolate({ inputRange: [0, 1], outputRange: [auroraRest + AURORA_RISE, auroraRest] }) }] }]}
      >
        <AuroraBands visibility={1} />
      </Animated.View>

      <SafeAreaView style={styles.column}>
        <View style={styles.hero} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <SoftGlow horizontalPadding={64} verticalPadding={35}>
            <View style={styles.mark}>
              <Animated.View
                style={[styles.halo, {
                  opacity:   halo.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.3, 0.16] }),
                  transform: [{ scale: halo.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.6, 1, 1.1] }) }],
                }]}
              >
                <Svg width={HALO_SIZE} height={HALO_SIZE}>
                  <Defs>
                    <RadialGradient id="planHalo" cx="50%" cy="50%" rx="50%" ry="50%">
                      <Stop offset="0" stopColor={planColour} stopOpacity={1} />
                      <Stop offset="1" stopColor={planColour} stopOpacity={0} />
                    </RadialGradient>
                  </Defs>
                  <Rect x="0" y="0" width="100%" height="100%" fill="url(#planHalo)" />
                </Svg>
              </Animated.View>
              <Animated.View style={{ transform: [{ scale: pop }] }}>
                <LaunchMark fill={fill} baseColor={UNFILLED_T} fillColor={planColour} />
              </Animated.View>
            </View>
          </SoftGlow>
        </View>

        <PopupCard gutter={24} maxWidth={360} padding={isCompact ? 16 : 20} gap={isCompact ? 8 : 12} style={[styles.card, { width: Math.min(windowWidth - 48, 360) }]}>
          <Text style={[styles.pill, { backgroundColor: planColour }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{content.role}</Text>
          <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.2}>{content.title}</Text>
          {Boolean(content.sub) && <Text style={styles.sub} maxFontSizeMultiplier={1.2}>{content.sub}</Text>}

          <ScrollView style={styles.perks} contentContainerStyle={{ gap: isCompact ? 4 : 8 }} showsVerticalScrollIndicator={false}>
            {content.rows.map((row, index) => (
              <View
                key={row.glyph}
                style={[styles.perk, { minHeight: isCompact ? 38 : 44 }]}
                accessible
                accessibilityLabel={[row.name, row.detail].filter(Boolean).join(", ")}
              >
                <Animated.View style={[styles.tile, isCompact && styles.tileCompact, { backgroundColor: tileColour, transform: [{ scale: tiles[index] }] }]}>
                  <Glyph name={row.glyph} size={24} color={planColour} />
                </Animated.View>
                <View style={styles.perkText}>
                  <Text style={styles.perkName} maxFontSizeMultiplier={1.2}>{row.name}</Text>
                  {Boolean(row.detail) && <Text style={styles.perkDetail} maxFontSizeMultiplier={1.2}>{row.detail}</Text>}
                </View>
              </View>
            ))}
          </ScrollView>

          {Boolean(content.billing) && <Text style={styles.sub} maxFontSizeMultiplier={1.2}>{content.billing}</Text>}

          <View style={styles.buttons}>
            <AppButton label={content.primary.label} onPress={() => leave(content.primary.action)} />
            {content.quiet && <AppButton label={content.quiet.label} variant="quiet" onPress={() => leave(content.quiet?.action ?? "close")} />}
          </View>
        </PopupCard>
      </SafeAreaView>
    </Animated.View>
  );
}

/**
 * Shows the card over whatever is on screen, tab bar and running session included. A plain view,
 * not a Modal: a Modal is a native presentation, and iOS may delay one while Apple's payment
 * sheet is closing. After a purchase it takes its turn once Apple's own box is gone.
 *
 * @param {{ sessionRunning: boolean, onStart: () => void }} props
 */
export default function PlanMoment({ sessionRunning, onStart }) {
  const { planMoment, dismissPlanMoment } = useUser() || {};
  const isPurchase = planMoment?.source === "purchase";
  const appleIsDone = useAfterSystemDialog(isPurchase);

  if (!planMoment || (isPurchase && !appleIsDone)) return null;

  return (
    <PlanMomentView
      key={planMoment.id}
      content={planCardContent({ ...planMoment, sessionRunning })}
      onDismiss={dismissPlanMoment}
      onStart={onStart}
    />
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, alignItems: "center", paddingBottom: 8 },
  hero:   { flex: 1, minHeight: 112, alignItems: "center", justifyContent: "center" },
  mark:   { width: LAUNCH_MARK_WIDTH, height: LAUNCH_MARK_HEIGHT },
  halo:   { position: "absolute", left: (LAUNCH_MARK_WIDTH - HALO_SIZE) / 2, top: (LAUNCH_MARK_HEIGHT - HALO_SIZE) / 2, width: HALO_SIZE, height: HALO_SIZE },

  card:  { flexShrink: 1, alignItems: "center" },
  pill:  { fontSize: 12, lineHeight: 16, fontFamily: FONTS.monoBold, color: COLORS.onAccent, paddingVertical: 3, paddingHorizontal: 14, borderRadius: 99, overflow: "hidden" },
  title: { color: COLORS.white, fontSize: 26, lineHeight: 31, fontFamily: FONTS.black, textAlign: "center" },
  sub:   { color: COLORS.textSoft, fontSize: 13, lineHeight: 18, fontFamily: FONTS.regular, textAlign: "center" },

  perks:       { flexShrink: 1, alignSelf: "stretch" },
  perk:        { flexDirection: "row", alignItems: "center", gap: 12 },
  tile:        { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  tileCompact: { width: 36, height: 36 },
  perkText:    { flex: 1 },
  perkName:    { color: COLORS.white, fontSize: 15, lineHeight: 20, fontFamily: FONTS.semiBold },
  perkDetail:  { color: COLORS.textSoft, fontSize: 12, lineHeight: 16, fontFamily: FONTS.mono },

  buttons: { alignSelf: "stretch", alignItems: "center" },
});
