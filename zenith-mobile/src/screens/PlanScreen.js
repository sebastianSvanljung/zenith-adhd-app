import React, { useState } from "react";
import { View, Text, ScrollView, SafeAreaView, TouchableOpacity, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import ScreenHeader from "../components/ScreenHeader";
import SectionCard from "../components/SectionCard";
import LegalLinks from "../components/LegalLinks";
import AppButton from "../components/AppButton";
import Glyph from "../components/Glyph";
import { TShape } from "../components/LaunchMark";
import { useTheme } from "../context/ThemeContext";
import { usePlanPurchases } from "../hooks/usePlanPurchases";
import { PLAN_ROWS } from "../utils/planCard";
import { PLAN_PRICES } from "../constants/plans";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SPACING, SURFACE } from "../constants/layout";

const PLAN_NAMES = ["PRO", "ELITE"];

const BILLING_DISCLOSURE =
  "Tamiro PRO and ELITE are auto-renewing monthly subscriptions billed to your Apple ID. " +
  "Your subscription renews automatically unless cancelled at least 24 hours before the current period ends. " +
  "Manage or cancel it any time in your Apple ID settings.";

// What the button under a plan does depends on what the person already pays for.
function planAction(shownPlan, purchases) {
  const { userRole, packageFor, offeringsLoading, buy, manage, managing, loadOfferings } = purchases;

  if (userRole === "ELITE" || userRole === shownPlan) {
    const label = managing ? "Opening…" : "Manage subscription";
    return { label, accessibilityLabel: "Manage subscription", onPress: manage, busy: managing };
  }

  const label = userRole === "PRO" ? "Upgrade to ELITE" : `Get ${shownPlan}`;
  const purchasePackage = packageFor(shownPlan);
  if (purchasePackage) {
    const spoken = userRole === "PRO" ? label : shownPlan;
    return {
      label,
      accessibilityLabel: `${spoken}, ${purchasePackage.product.priceString} per month`,
      onPress: () => buy(purchasePackage),
      busy: purchases.purchaseLoading,
    };
  }
  if (offeringsLoading) return { label: "Loading plans…", accessibilityLabel: "Loading plans", busy: true };

  return {
    label,
    accessibilityLabel: `${shownPlan}, ${PLAN_PRICES[shownPlan]} per month. Tap to retry loading plans.`,
    onPress: () => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      loadOfferings({ announceFailure: true });
    },
    busy: false,
  };
}

export default function PlanScreen({ navigation, route }) {
  const { accentColor } = useTheme();
  const purchases = usePlanPurchases();
  const { userRole, packageFor } = purchases;
  const [shownPlan, setShownPlan] = useState(route?.params?.plan ?? (userRole === "ELITE" ? "ELITE" : "PRO"));

  const colorOf = plan => (plan === "ELITE" ? COLORS.gold : accentColor);
  const priceOf = plan => packageFor(plan)?.product.priceString ?? PLAN_PRICES[plan];
  const planColor = colorOf(shownPlan);
  const action = planAction(shownPlan, purchases);

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Your plan" onBack={() => navigation.goBack()}>
        <View style={styles.currentPill}>
          <Text style={styles.currentText}>YOU&apos;RE ON {userRole === "PRO" || userRole === "ELITE" ? userRole : "FREE"}</Text>
        </View>
      </ScreenHeader>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.segments}>
          {PLAN_NAMES.map(plan => {
            const selected = plan === shownPlan;
            return (
              <TouchableOpacity
                key={plan}
                style={[styles.segment, selected && { backgroundColor: colorOf(plan) }]}
                onPress={() => { Haptics.selectionAsync(); setShownPlan(plan); }}
                accessibilityRole="tab"
                accessibilityLabel={`${plan} plan`}
                accessibilityState={{ selected }}
              >
                <Text style={[styles.segmentName, selected && styles.segmentSelected]}>{plan}</Text>
                <Text style={[styles.segmentPrice, selected && styles.segmentSelected]}>{priceOf(plan)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <SectionCard>
          <View style={styles.hero}>
            <View style={styles.heroWords}>
              <Text style={styles.planName}>Tamiro {shownPlan}</Text>
              <Text style={styles.planPrice}>{priceOf(shownPlan)} a month</Text>
            </View>
            <TShape width={52} color={planColor} />
          </View>

          {PLAN_ROWS[shownPlan].map(row => (
            <View key={row.glyph} style={styles.perk} accessible>
              <View style={[styles.perkTile, { backgroundColor: planColor + "22" }]}>
                <Glyph name={row.glyph} size={22} color={planColor} />
              </View>
              <View style={styles.perkWords}>
                <Text style={styles.perkName}>{row.name}</Text>
                <Text style={styles.perkDetail}>{row.detail}</Text>
              </View>
            </View>
          ))}

          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: planColor }, action.busy && styles.actionBusy]}
            onPress={action.onPress}
            disabled={action.busy}
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel}
          >
            <Text style={styles.actionText}>{action.label}</Text>
          </TouchableOpacity>
          {purchases.offeringsError && (
            <Text style={styles.note}>Couldn&apos;t reach the App Store. Tap the button to try again.</Text>
          )}
        </SectionCard>

        <SectionCard>
          <AppButton
            label="Restore purchases"
            variant="quiet"
            loading={purchases.restoring}
            disabled={purchases.purchaseLoading}
            accessibilityHint="Turns on a plan you have already paid for with this Apple ID"
            onPress={purchases.restore}
          />
          <Text style={styles.note}>{BILLING_DISCLOSURE}</Text>
          <LegalLinks navigation={navigation} />
        </SectionCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, paddingBottom: 40, gap: 12 },

  currentPill: { backgroundColor: COLORS.text, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  currentText: { color: COLORS.onAccent, fontSize: 11, fontFamily: FONTS.monoBold },

  segments: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 14, backgroundColor: SURFACE.ceremony },
  segment:  { flex: 1, flexDirection: "row", gap: 8, minHeight: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  segmentName:     { color: COLORS.white, fontSize: 14, fontFamily: FONTS.black },
  segmentPrice:    { color: COLORS.white, fontSize: 12, fontFamily: FONTS.monoBold },
  segmentSelected: { color: COLORS.onAccent },

  hero:      { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  heroWords: { flex: 1, gap: 2 },
  planName:  { color: COLORS.white, fontSize: 24, fontFamily: FONTS.black },
  planPrice: { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.regular },

  perk:       { flexDirection: "row", alignItems: "center", gap: 12 },
  perkTile:   { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  perkWords:  { flex: 1 },
  perkName:   { color: COLORS.white, fontSize: 14, fontFamily: FONTS.semiBold },
  perkDetail: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.monoBold },

  actionButton: { minHeight: 50, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  actionBusy:   { opacity: 0.5 },
  actionText:   { color: COLORS.onAccent, fontSize: 15, fontFamily: FONTS.black },
  note:         { color: COLORS.textMuted, fontSize: 11, lineHeight: 16, textAlign: "center", fontFamily: FONTS.regular },
});
