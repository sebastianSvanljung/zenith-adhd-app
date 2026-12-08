import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, SafeAreaView, RefreshControl,
} from "react-native";
import { useAuth } from "@clerk/clerk-expo";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import ScreenHeader from "../components/ScreenHeader";
import DeepFocusCard from "../components/DeepFocusCard";
import DeleteAccountModal from "../components/DeleteAccountModal";
import { LEGAL_LINKS } from "../components/LegalLinks";
import { isDeepFocusAvailable } from "../services/deepFocus";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";

export default function SettingsScreen({ navigation }) {
  const { signOut } = useAuth();
  const { user, fetchUser } = useUser();
  const { accentColor } = useTheme();
  const [refreshing,      setRefreshing]      = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const accountName = user?.email_address ?? "Your account";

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
        {isDeepFocusAvailable() && <DeepFocusCard />}

        <View style={styles.listCard}>
          <View style={styles.account} accessible>
            <View style={[styles.initial, { backgroundColor: accentColor }]}>
              <Text style={styles.initialText} maxFontSizeMultiplier={1.2}>{accountName[0].toUpperCase()}</Text>
            </View>
            <View style={styles.accountWords}>
              <Text style={styles.accountName} numberOfLines={1} ellipsizeMode="middle">{accountName}</Text>
              <Text style={styles.accountLevel}>Level {user?.level ?? 1}</Text>
            </View>
          </View>
          <TouchableOpacity
            style={[styles.listRow, styles.divided]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              signOut();
            }}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
          >
            <Text style={styles.rowText}>Sign out</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.listCard}>
          {LEGAL_LINKS.map((legalLink, linkIndex) => (
            <TouchableOpacity
              key={legalLink.screen}
              style={[styles.listRow, linkIndex > 0 && styles.divided]}
              onPress={() => {
                Haptics.selectionAsync();
                navigation.navigate(legalLink.screen);
              }}
              accessibilityRole="button"
              accessibilityLabel={legalLink.label}
            >
              <Text style={styles.rowText}>{legalLink.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.listCard, styles.deleteCard]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setShowDeleteModal(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Delete account"
        >
          <Text style={styles.deleteTitle}>Delete account</Text>
          <Text style={styles.deleteDetail}>Removes your progress, credits and history for good.</Text>
        </TouchableOpacity>

        {__DEV__ && (
          <View style={styles.listCard}>
            {[{ label: "Debug: finished session", everything: false }, { label: "Debug: finished session with loot", everything: true }].map(({ label, everything }, rowIndex) => (
              <TouchableOpacity
                key={label}
                style={[styles.listRow, rowIndex > 0 && styles.divided]}
                onPress={() => navigation.navigate("RewardDebug", { everything })}
                accessibilityRole="button"
                accessibilityLabel={label}
              >
                <Text style={styles.rowText}>{label}</Text>
                <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={styles.versionBadge}>
          <Text style={styles.versionText}>v{Constants.expoConfig?.version ?? "1.8.0"}</Text>
        </View>
      </ScrollView>

      {showDeleteModal && <DeleteAccountModal onClose={() => setShowDeleteModal(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  scroll:  { flex: 1 },
  content: { padding: SPACING.screenPadding, gap: 12, paddingBottom: 40 },

  // SectionCard's surface without its padding, so rows can run edge to edge.
  listCard: {
    backgroundColor: SURFACE.ceremony,
    borderWidth:     1,
    borderColor:     "rgba(255,255,255,0.08)",
    borderRadius:    RADIUS.large,
  },
  listRow: {
    minHeight:         50,
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "space-between",
    paddingHorizontal: 18,
  },
  divided: { borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" },
  rowText: { color: COLORS.white, fontSize: 14, fontFamily: FONTS.semiBold },

  account:      { flexDirection: "row", alignItems: "center", gap: 14, padding: 18, paddingBottom: 14 },
  initial:      { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  initialText:  { color: COLORS.onAccent, fontSize: 18, fontFamily: FONTS.black },
  accountWords: { flex: 1, gap: 2 },
  accountName:  { color: COLORS.white, fontSize: 14, fontFamily: FONTS.bold },
  accountLevel: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular },

  deleteCard:   { paddingHorizontal: 18, paddingVertical: 14, gap: 4 },
  deleteTitle:  { color: COLORS.dangerText, fontSize: 14, fontFamily: FONTS.bold },
  deleteDetail: { color: COLORS.textMuted, fontSize: 12, lineHeight: 18, fontFamily: FONTS.regular },

  versionBadge: {
    alignSelf:         "center",
    backgroundColor:   SURFACE.ceremony,
    borderRadius:      20,
    paddingHorizontal: 12,
    paddingVertical:   5,
  },
  versionText: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.monoBold },
});
