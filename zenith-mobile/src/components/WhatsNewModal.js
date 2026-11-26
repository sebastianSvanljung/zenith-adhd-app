import React, { useEffect, useRef } from "react";
import { Modal, View, Text, Animated, Easing, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import PopupCard, { popupCardColor } from "./PopupCard";
import AppButton from "./AppButton";
import Glyph from "./Glyph";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { tintOnto } from "../utils/tintOnto";
import { GLYPHS } from "../constants/glyphs";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";

const FADE_MS = 200;
const TILE_TINT = 0.14;

/** @param {number} count */
function earlierLine(count) {
  return count === 1 ? "1 earlier update is in Release Notes" : `${count} earlier updates are in Release Notes`;
}

/**
 * One calm card after an update: the newest release only, with the earlier ones pointed to and
 * never stacked up as cards to get through. It fades in and that is all: it is a note to read,
 * not a reward.
 *
 * @param {{
 *   visible: boolean,
 *   release?: { version: string, title: string, points: { glyph?: string, text: string }[] } | null,
 *   missedCount?: number,
 *   onClose: () => void,
 *   onSeeAll: () => void,
 * }} props
 */
export default function WhatsNewModal({ visible, release = null, missedCount = 0, onClose, onSeeAll }) {
  const { accentColor } = useTheme() || {};
  const accent = accentColor || COLORS.accent;
  const reduceMotion = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();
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
    const opening = Animated.timing(fade, { toValue: 1, duration: FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true });
    opening.start();
    return () => opening.stop();
  }, [visible, reduceMotion]);

  if (!visible || !release) return null;

  const tileColor = tintOnto(popupCardColor(accent), accent, TILE_TINT);

  return (
    <Modal transparent animationType="none" visible onRequestClose={onClose}>
      <Animated.View style={[styles.root, { opacity: fade, backgroundColor: SURFACE.overlay }]}>
        <PopupCard accessibilityViewIsModal style={{ maxHeight: windowHeight * 0.85 }}>
          <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.2}>{release.title}</Text>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.points} showsVerticalScrollIndicator={false}>
            {release.points.map(point => (
              <View key={point.text} style={styles.point} accessible accessibilityLabel={point.text}>
                <View style={[styles.tile, { backgroundColor: tileColor }]}>
                  {point.glyph && GLYPHS[point.glyph]
                    ? <Glyph name={point.glyph} size={27} color={accent} />
                    : <View style={[styles.dot, { backgroundColor: accent }]} />}
                </View>
                <Text style={styles.pointText} maxFontSizeMultiplier={1.2}>{point.text}</Text>
              </View>
            ))}
          </ScrollView>

          <View style={styles.buttons}>
            <AppButton label="Got it" onPress={onClose} />
            {missedCount > 0 && <Text style={styles.earlier} maxFontSizeMultiplier={1.2}>{earlierLine(missedCount)}</Text>}
            <AppButton label="See every change" variant="quiet" onPress={onSeeAll} style={styles.seeAll} />
          </View>
        </PopupCard>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center" },

  title: { color: COLORS.white, fontSize: 22, fontFamily: FONTS.black, textAlign: "center" },

  scroll:    { flexShrink: 1 },
  points:    { gap: 12, paddingVertical: 4 },
  point:     { flexDirection: "row", alignItems: "center", gap: 12 },
  tile:      { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  dot:       { width: 8, height: 8, borderRadius: 4 },
  pointText: { flex: 1, color: COLORS.textSoft, fontSize: 15, lineHeight: 22, fontFamily: FONTS.regular },

  buttons: { gap: 6, marginTop: 4 },
  earlier: { color: COLORS.textSoft, fontSize: 13, fontFamily: FONTS.regular, textAlign: "center", marginTop: 4 },
  seeAll:  { alignSelf: "center" },
});
