import React, { useState } from "react";
import { Modal, View, Text, ScrollView, Pressable, Alert, StyleSheet, useWindowDimensions } from "react-native";
import { useAuth } from "@clerk/clerk-expo";
import * as Haptics from "expo-haptics";
import PopupCard from "./PopupCard";
import AppButton from "./AppButton";
import { useUser } from "../context/UserContext";
import { usePlanPurchases } from "../hooks/usePlanPurchases";
import { deleteAccount } from "../services/api";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";

/** Mounted only while open. @param {{ onClose: () => void }} props */
export default function DeleteAccountModal({ onClose }) {
  const { signOut } = useAuth();
  const { refreshToken } = useUser();
  const { userRole, manage, managing } = usePlanPurchases();
  const { height: windowHeight } = useWindowDimensions();
  const [deleting, setDeleting] = useState(false);

  // Only Apple can stop a subscription, so a paying person has to hear that before deleting.
  const isPaying = userRole === "PRO" || userRole === "ELITE";

  const confirmDelete = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setDeleting(true);
    try {
      await refreshToken();
      await deleteAccount();
      await signOut();
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", "Failed to delete account. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const close = () => {
    if (!deleting) onClose();
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={close}>
      <View style={styles.root}>
        <PopupCard onAccessibilityEscape={close}>
          <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.2}>Delete your account?</Text>

          <ScrollView style={{ maxHeight: windowHeight * 0.4 }} contentContainerStyle={styles.body}>
            <Text style={styles.text}>
              Your progress, credits, achievements and history are removed. This cannot be undone.
            </Text>
            {isPaying && (
              <View style={styles.warning}>
                <Text style={styles.warningText}>
                  Deleting does not stop your {userRole} subscription. Cancel it with Apple first, or you keep paying.
                </Text>
                <AppButton label="Manage subscription" variant="secondary" loading={managing} onPress={manage} />
              </View>
            )}
          </ScrollView>

          <Pressable
            style={[styles.deleteButton, deleting && styles.busy]}
            onPress={confirmDelete}
            disabled={deleting}
            accessibilityRole="button"
            accessibilityLabel="Delete my account"
            accessibilityHint="This permanently deletes your account and cannot be undone"
          >
            <Text style={styles.deleteText}>{deleting ? "Deleting..." : "Delete my account"}</Text>
          </Pressable>
          <AppButton label="Keep my account" variant="quiet" disabled={deleting} onPress={close} />
        </PopupCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root:  { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: SURFACE.overlay },
  title: { color: COLORS.white, fontSize: 20, fontFamily: FONTS.black },
  body:  { gap: 12 },
  text:  { color: COLORS.textSoft, fontSize: 14, lineHeight: 20, fontFamily: FONTS.regular },

  warning:     { gap: 10, borderWidth: 1, borderColor: COLORS.gold, borderRadius: RADIUS.medium, padding: 14 },
  warningText: { color: COLORS.white, fontSize: 13, lineHeight: 19, fontFamily: FONTS.semiBold },

  deleteButton: {
    minHeight:      46,
    alignItems:     "center",
    justifyContent: "center",
    borderWidth:    1,
    borderColor:    COLORS.dangerText,
    borderRadius:   RADIUS.medium,
  },
  deleteText: { color: COLORS.dangerText, fontSize: 14, fontFamily: FONTS.black },
  busy:       { opacity: 0.5 },
});
