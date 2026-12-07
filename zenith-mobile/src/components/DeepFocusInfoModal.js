import React from "react";
import { Modal, View, Text, ScrollView, Pressable, StyleSheet, useWindowDimensions } from "react-native";
import PopupCard from "./PopupCard";
import AppButton from "./AppButton";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";

const POINTS = [
  "Closes the apps you choose while a session runs.",
  "They open when you finish, or while your pause time lasts.",
  "Turn it off any time, with no penalty.",
  "Tamiro never sees which apps you pick.",
  "Still closed after a restart? Open Tamiro.",
];

/** @param {{ visible: boolean, onClose: () => void }} props */
export default function DeepFocusInfoModal({ visible, onClose }) {
  const { height: windowHeight } = useWindowDimensions();

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: SURFACE.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <PopupCard onAccessibilityEscape={onClose}>
          <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.2}>What is Deep Focus?</Text>
          <ScrollView style={{ maxHeight: windowHeight * 0.55 }} contentContainerStyle={styles.body}>
            {POINTS.map(point => <Text key={point} style={styles.text}>{point}</Text>)}
          </ScrollView>
          <AppButton label="Got it" onPress={onClose} />
        </PopupCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, alignItems: "center", justifyContent: "center" },
  title:   { color: COLORS.white, fontSize: 20, fontFamily: FONTS.black },
  body:    { gap: 12 },
  text:  { color: COLORS.textSoft, fontSize: 14, lineHeight: 20, fontFamily: FONTS.regular },
});
