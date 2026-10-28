import React, { useState, useRef, useEffect } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet, Animated } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";

const ENTRANCE_MS = 220;

// One page's content. It is remounted for every page (the caller keys it by page),
// so this small entrance plays again each time someone taps Next: the page fades in
// and the icon settles with a soft spring. Deliberately gentle, since this is an
// interruption to read, not a reward. Reduce Motion skips it.
function PageContent({ release, accentColor }) {
  const reduceMotion = useReducedMotion();
  const fade = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const pop  = useRef(new Animated.Value(reduceMotion ? 1 : 0.8)).current;

  useEffect(() => {
    if (reduceMotion) { fade.setValue(1); pop.setValue(1); return; }

    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: ENTRANCE_MS, useNativeDriver: true }),
      Animated.spring(pop,  { toValue: 1, tension: 120, friction: 8, useNativeDriver: true }),
    ]).start();
  }, [reduceMotion, fade, pop]);

  return (
    <Animated.View style={[styles.page, { opacity: fade }]}>
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Ionicons name={release.icon} size={36} color={accentColor} />
      </Animated.View>

      <Text style={styles.title}>{release.title}</Text>

      <View style={styles.points}>
        {release.points.map((point, index) => (
          <View key={index} style={styles.pointRow}>
            <Ionicons name={point.icon} size={18} color={accentColor} style={styles.pointIcon} />
            <Text style={styles.pointText}>{point.text}</Text>
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

// One page per release the person has not seen yet, oldest first. Closes after the last one.
export default function WhatsNewModal({ visible, releases = [], onClose }) {
  const { accentColor } = useTheme() || {};
  const activeAccentColor = accentColor || COLORS.accent;
  const [pageIndex, setPageIndex] = useState(0);
  const reduceMotion = useReducedMotion();

  // The card's own entrance — separate from PageContent's per-page fade+pop,
  // and only plays once when the modal opens, not on every "Next" tap, which
  // would feel repetitive. Same spring/timing values as LevelUpModal's card
  // entrance, so this reads as the same family of motion as the rest of the
  // app's celebration modals instead of the one that doesn't bounce.
  const cardScale   = useRef(new Animated.Value(reduceMotion ? 1 : 0.7)).current;
  const cardOpacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (!visible) return;
    if (reduceMotion) {
      Animated.timing(cardOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
      return;
    }
    Animated.parallel([
      Animated.spring(cardScale,   { toValue: 1, tension: 60, friction: 7, useNativeDriver: true }),
      Animated.timing(cardOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [visible, reduceMotion, cardScale, cardOpacity]);

  const release = releases[pageIndex];
  if (!visible || !release) return null;

  const isLastPage = pageIndex >= releases.length - 1;
  const handleButton = () => {
    if (isLastPage) { onClose(); return; }
    setPageIndex(index => index + 1);
  };

  return (
    <Modal transparent animationType="fade" visible={visible}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.card, { opacity: cardOpacity, transform: [{ scale: cardScale }] }]}>
          {releases.length > 1 && (
            <Text style={styles.pageCount}>{pageIndex + 1} of {releases.length}</Text>
          )}

          <PageContent key={release.version} release={release} accentColor={activeAccentColor} />

          <TouchableOpacity
            style={[styles.button, { backgroundColor: activeAccentColor }]}
            onPress={handleButton}
            activeOpacity={0.8}
          >
            <Text style={styles.buttonText}>{isLastPage ? "Nice!" : "Next"}</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex:            1,
    backgroundColor: "rgba(0,0,0,0.75)",
    alignItems:      "center",
    justifyContent:  "center",
    padding:         24,
  },
  card: {
    width:           "100%",
    maxWidth:        360,
    backgroundColor: COLORS.surface,
    borderWidth:     1,
    borderColor:     COLORS.border,
    borderRadius:    18,
    padding:         28,
    alignItems:      "center",
    gap:             12,
  },
  pageCount: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.mono, letterSpacing: 1 },

  page:  { alignSelf: "stretch", alignItems: "center", gap: 12 },
  title: { color: COLORS.text, fontSize: 20, fontFamily: FONTS.bold, textAlign: "center" },

  points:    { alignSelf: "stretch", gap: 14, marginTop: 4 },
  pointRow:  { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  pointIcon: { width: 22, marginTop: 1 },
  pointText: { flex: 1, color: COLORS.textMuted, fontSize: 14, lineHeight: 20, fontFamily: FONTS.regular },

  button: {
    borderRadius:      10,
    paddingVertical:   14,
    paddingHorizontal: 32,
    marginTop:         8,
  },
  buttonText: {
    color:         "#030712",
    fontSize:      14,
    fontFamily:    FONTS.black,
    fontWeight:    "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
});
