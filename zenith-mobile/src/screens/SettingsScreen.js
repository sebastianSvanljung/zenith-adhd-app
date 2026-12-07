import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, SafeAreaView, RefreshControl, Modal, Alert,
} from "react-native";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import ScreenHeader from "../components/ScreenHeader";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import { deleteAccount } from "../services/api";
import DeepFocusTrialCard from "../components/DeepFocusTrialCard";
import SectionCard from "../components/SectionCard";
import LegalLinks from "../components/LegalLinks";

export default function SettingsScreen({ navigation }) {
  const { signOut } = useAuth();
  const { user, fetchUser, refreshToken } = useUser();
  const { accentColor } = useTheme();
  const [refreshing,      setRefreshing]      = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting,        setDeleting]        = useState(false);

  const handleDeleteAccount = async () => {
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

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchUser();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Settings" onBack={() => navigation.goBack()} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accentColor} />}
      >
        <DeepFocusTrialCard />

        {/* Account */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account</Text>
          {user?.email_address && <Row label="Email" value={user.email_address} numberOfLines={1} />}
          <Row label="Level" value={String(user?.level ?? 1)} />
        </View>

        {/* Account actions */}
        <View style={styles.actionCard}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              signOut();
            }}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
          >
            <Text style={styles.actionText}>Sign out</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionRow, styles.actionRowDivided]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setShowDeleteModal(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Delete account"
          >
            <Text style={[styles.actionText, styles.actionTextDestructive]}>Delete account</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.actionFootnote}>
          Deleting your account permanently will remove all progress and credits!
        </Text>

        <SectionCard>
          <LegalLinks navigation={navigation} />
        </SectionCard>

        <View style={styles.versionBadge}>
          <Text style={styles.versionText}>v{Constants.expoConfig?.version ?? "1.8.0"}</Text>
        </View>
      </ScrollView>

      {/* Confirmation modal */}
      <Modal visible={showDeleteModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Account</Text>
            <Text style={styles.modalBody}>
              This permanently deletes your account, all progress, credits, and achievements. This cannot be undone.
            </Text>
            <TouchableOpacity
              style={styles.modalConfirmBtn}
              onPress={handleDeleteAccount}
              disabled={deleting}
              accessibilityRole="button"
              accessibilityLabel="Yes, delete my account"
              accessibilityHint="This permanently deletes your account and cannot be undone"
            >
              <Text style={styles.modalConfirmText}>
                {deleting ? "Deleting..." : "Yes, delete my account"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={() => setShowDeleteModal(false)}
              disabled={deleting}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/** @param {{ label: string, value: React.ReactNode, valueColor?: string, numberOfLines?: number }} props */
function Row({ label, value, valueColor, numberOfLines }) {
  return (
    <View style={rowStyles.row}>
      <Text style={rowStyles.label}>{label}</Text>
      <Text
        style={[rowStyles.value, valueColor && { color: valueColor }]}
        numberOfLines={numberOfLines}
        ellipsizeMode="middle"
      >
        {value}
      </Text>
    </View>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.04)",
  },
  label: {
    color:         "rgba(255,255,255,0.55)",
    fontSize:      11,
    letterSpacing: 1,
    textTransform: "uppercase",
    flexShrink:    0,
  },
  value: {
    color:      "rgba(255,255,255,0.8)",
    fontSize:   12,
    fontFamily: FONTS.semiBold,
    flexShrink: 1,
    textAlign:  "right",
  },
});

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  scroll:  { flex: 1 },
  content: { padding: SPACING.screenPadding, gap: 14, paddingBottom: 32 },
  card: {
    backgroundColor: SURFACE.card,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.large,
    padding:         18,
    gap:             2,
  },
  cardTitle: { color: COLORS.text, fontSize: 13, fontFamily: FONTS.bold, marginBottom: 6 },
  actionCard: {
    backgroundColor: "rgba(0,0,0,0.25)",
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.06)",
    borderRadius:    16,
    overflow:        "hidden",
  },
  actionRow: {
    paddingVertical: 15,
    alignItems:      "center",
  },
  actionRowDivided: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.06)",
  },
  actionText: {
    color:      COLORS.text,
    fontSize:   15,
    fontFamily: FONTS.semiBold,
  },
  actionTextDestructive: { color: COLORS.red },
  actionFootnote: {
    color:      COLORS.red,
    fontSize:   11,
    lineHeight: 16,
    textAlign:  "center",
    marginTop:  -6,
    paddingHorizontal: 16,
  },
  versionBadge: {
    alignSelf:         "center",
    backgroundColor:   "rgba(5,8,15,0.7)",
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.1)",
    borderRadius:      20,
    paddingHorizontal: 10,
    paddingVertical:   4,
    marginBottom:      8,
  },
  versionText: { color: "rgba(255,255,255,0.5)", fontSize: 11, textAlign: "center", letterSpacing: 1 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    backgroundColor: "#111",
    borderWidth: 1,
    borderColor: "rgba(255,34,68,0.3)",
    borderRadius: 16,
    padding: 24,
    width: "100%",
    gap: 12,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontFamily: FONTS.bold },
  modalBody:  { color: COLORS.textMuted, fontSize: 13, lineHeight: 20 },
  modalConfirmBtn: {
    backgroundColor: "rgba(255,34,68,0.15)",
    borderWidth: 1,
    borderColor: "rgba(255,34,68,0.5)",
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
    marginTop: 4,
  },
  modalConfirmText: { color: COLORS.red, fontSize: 14, fontFamily: FONTS.semiBold },
  modalCancelBtn: {
    padding: 12,
    alignItems: "center",
  },
  modalCancelText: { color: COLORS.textMuted, fontSize: 13 },
});
