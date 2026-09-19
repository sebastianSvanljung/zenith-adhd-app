import React, { useState } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";

// One page per release the person has not seen yet, oldest first. Closes after the last one.
export default function WhatsNewModal({ visible, releases = [], onClose }) {
  const { accentColor } = useTheme() || {};
  const activeAccentColor = accentColor || COLORS.accent;
  const [pageIndex, setPageIndex] = useState(0);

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
        <View style={styles.card}>
          {releases.length > 1 && (
            <Text style={styles.pageCount}>{pageIndex + 1} of {releases.length}</Text>
          )}
          <Ionicons name={release.icon} size={36} color={activeAccentColor} />
          <Text style={styles.title}>{release.title}</Text>
          <Text style={styles.body}>{release.body}</Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: activeAccentColor }]}
            onPress={handleButton}
            activeOpacity={0.8}
          >
            <Text style={styles.buttonText}>{isLastPage ? "Nice!" : "Next"}</Text>
          </TouchableOpacity>
        </View>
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
  title: { color: COLORS.text, fontSize: 20, fontFamily: FONTS.bold, textAlign: "center" },
  body:  { color: COLORS.textMuted, fontSize: 14, lineHeight: 22, textAlign: "center" },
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
