import React, { useState, useEffect, useCallback } from "react";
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
import { COLORS, WINDOW_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import onboardingRefs from "../utils/onboardingRefs";
import { deleteAccount, syncSubscription } from "../services/api";
import AppButton from "../components/AppButton";
import { planFromCustomerInfo, planPeriod, describePurchaseError, confirmPlanWithServer } from "../utils/subscription";
import { PLAN_SUMMARY } from "../constants/plans";
import Purchases from "react-native-purchases";

const WEBSITE_URL = process.env.EXPO_PUBLIC_WEBSITE_URL || "https://tamiroapp.org";

// Name and effect are separate so the row can color the name and set the effect in
// mono, instead of one sentence with full stops.
const CLOCK_ROWS = [
  { time: "12AM – 5AM",  name: "Red Zone",    effect: "rewards ×0.5", color: WINDOW_COLORS.redZone },
  { time: "8AM – 11AM",  name: "Peak window", effect: "XP ×1.25",     color: WINDOW_COLORS.peak },
  { time: "10PM – 12AM", name: "Hyperfocus",  effect: "XP ×1.5",      color: WINDOW_COLORS.hyperfocus },
];

const PLAN_DETAILS = {
  PRO:   { price: "€4.99 / month", perks: PLAN_SUMMARY.PRO },
  ELITE: { price: "€9.99 / month", perks: PLAN_SUMMARY.ELITE },
};

const LEGAL_LINKS = [
  { label: "Terms of Use",   screen: "Terms" },
  { label: "Privacy Policy", screen: "Privacy" },
  { label: "Refund Policy",  screen: "Refund" },
];

const BILLING_DISCLOSURE =
  "Tamiro PRO and ELITE are auto-renewing monthly subscriptions billed to your Apple ID. " +
  "Your subscription renews automatically unless cancelled at least 24 hours before the current period ends. " +
  "Manage or cancel it any time in your Apple ID settings.";

function resolvePlanTier(purchasePackage) {
  const packageDescriptor = `${purchasePackage.identifier ?? ""} ${purchasePackage.product?.identifier ?? ""} ${purchasePackage.product?.title ?? ""}`.toUpperCase();
  if (packageDescriptor.includes("ELITE")) return "ELITE";
  if (packageDescriptor.includes("PRO"))   return "PRO";
  return null;
}

/** @param {{ purchasePackage: import("react-native-purchases").PurchasesPackage, accentColor: string, purchaseLoading: boolean, onPress: () => void, labelOverride?: string }} props */
function PurchaseButton({ purchasePackage, accentColor, purchaseLoading, onPress, labelOverride }) {
  const planTier = resolvePlanTier(purchasePackage);
  return (
    <TouchableOpacity
      style={[
        styles.upgradeBtn,
        { borderColor: accentColor + "55" },
        purchaseLoading && { opacity: 0.5 },
      ]}
      onPress={onPress}
      disabled={purchaseLoading}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${labelOverride ?? planTier ?? purchasePackage.product.title}, ${purchasePackage.product.priceString} per month`}
    >
      <View style={styles.planRow}>
        <Text style={[styles.upgradeBtnText, { color: accentColor }]}>
          {labelOverride ?? planTier ?? purchasePackage.product.title}
        </Text>
        <Text style={[styles.upgradePriceText, { color: accentColor + "99" }]}>
          {purchasePackage.product.priceString} / month
        </Text>
      </View>
      {planTier && <Text style={styles.planPerks}>{PLAN_DETAILS[planTier].perks}</Text>}
    </TouchableOpacity>
  );
}

export default function SettingsScreen({ navigation }) {
  const { signOut } = useAuth();
  const { user, fetchUser, refreshToken, showPurchasedPlan, showPlanMoment } = useUser();
  const { accentColor } = useTheme();
  const [refreshing,          setRefreshing]          = useState(false);
  const [showDeleteModal,     setShowDeleteModal]     = useState(false);
  const [deleting,            setDeleting]            = useState(false);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [offerings,           setOfferings]           = useState(null);
  const [offeringsLoading,    setOfferingsLoading]    = useState(false);
  const [purchaseLoading,     setPurchaseLoading]     = useState(false);
  const [restoring,           setRestoring]           = useState(false);
  const [offeringsError,      setOfferingsError]      = useState(false);

  const userRole   = user?.role ?? "FREE";
  const tierColor  = userRole === "ELITE" ? "#fbbf24" : userRole === "PRO" ? accentColor : "rgba(255,255,255,0.35)";

  const loadOfferings = useCallback(async ({ announceFailure = false } = {}) => {
    // ELITE has nothing above it to upgrade to. PRO still needs the catalog, to
    // offer ELITE as an in-app upgrade instead of only via Apple's system screen.
    if (userRole === "ELITE") return;
    setOfferingsLoading(true);
    setOfferingsError(false);
    try {
      const availableOfferings = await Purchases.getOfferings();
      if (availableOfferings.current?.availablePackages?.length) {
        setOfferings(availableOfferings.current);
      } else {
        setOfferingsError(true);
        console.warn("[Settings] RevenueCat returned no current offering with packages");
        if (announceFailure) {
          Alert.alert("Plans unavailable", "Couldn't load subscription plans from the App Store. Please try again in a moment.");
        }
      }
    } catch (offeringsFetchError) {
      setOfferingsError(true);
      console.warn("[Settings] getOfferings failed:", offeringsFetchError?.message);
      if (announceFailure) {
        Alert.alert("Plans unavailable", offeringsFetchError?.message ?? "Couldn't reach the App Store. Please try again.");
      }
    } finally {
      setOfferingsLoading(false);
    }
  }, [userRole]);

  useEffect(() => { loadOfferings(); }, [loadOfferings]);

  // Brings the server up to date behind a plan that is already on screen.
  const syncPlanWithServer = async (plan) => {
    try {
      await refreshToken();
      await confirmPlanWithServer({ plan, sync: syncSubscription });
      await fetchUser();
    } catch (syncError) {
      console.warn("[Settings] plan sync failed:", syncError?.message);
    }
  };

  // Shows a plan the moment Apple confirms it, with its card. Returns the plan, or null if
  // none is active. `source` is "purchase" or "restore".
  const unlockPlan = (customerInfo, source) => {
    const plan = planFromCustomerInfo(customerInfo);
    if (!plan) return null;
    // A restore also says how long the plan lasts.
    const period = source === "restore" ? planPeriod(customerInfo, plan.role) : {};
    showPlanMoment({ role: plan.role, fromRole: userRole, source, ...period });
    showPurchasedPlan(plan);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    syncPlanWithServer(plan);
    return plan;
  };

  const handlePurchase = async (purchasePackage) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setPurchaseLoading(true);
    try {
      const { customerInfo } = await Purchases.purchasePackage(purchasePackage);
      // Apple accepted the payment but reports no active plan yet: say so, and ask the server.
      if (!unlockPlan(customerInfo, "purchase")) {
        Alert.alert("Payment received", "Your plan isn't active yet. Tap Restore purchases in a moment.");
        await fetchUser();
      }
    } catch (purchaseError) {
      const problem = describePurchaseError(purchaseError);
      if (!problem) return;
      if (problem.kind !== "pending") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(problem.title, problem.message);
    } finally {
      setPurchaseLoading(false);
    }
  };

  const handleRestore = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRestoring(true);
    try {
      const plan = unlockPlan(await Purchases.restorePurchases(), "restore");
      if (!plan) Alert.alert("Nothing to restore", "This Apple ID has no active Tamiro plan.");
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Restore failed", "Couldn't reach the App Store. Please try again.");
    } finally {
      setRestoring(false);
    }
  };

  const handleManageSubscription = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSubscriptionLoading(true);
    try {
      await Purchases.showManageSubscriptions();
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", "Could not open subscription management. Please try again.");
    } finally {
      setSubscriptionLoading(false);
    }
  };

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

  const eliteUpgradePackage = userRole === "PRO"
    ? offerings?.availablePackages.find(purchasePackage => resolvePlanTier(purchasePackage) === "ELITE")
    : null;

  const currentHour = new Date().getHours();
  const isRedZone   = currentHour >= 0 && currentHour < 5;

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Settings" onBack={() => navigation.goBack()} />

      <ScrollView
        ref={onboardingRefs.settingsScroll}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accentColor} />}
      >
        {/* Account */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account</Text>
          {user?.email_address && <Row label="Email" value={user.email_address} numberOfLines={1} />}
          <Row label="Level" value={String(user?.level ?? 1)} />
        </View>

        {/* Subscription */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Subscription</Text>
          <View style={styles.subscriptionTierRow}>
            <Text style={styles.subscriptionTierLabel}>Current plan</Text>
            <Text style={[styles.subscriptionTierValue, { color: tierColor }]}>{userRole}</Text>
          </View>

          {userRole === "ELITE" ? (
            <TouchableOpacity
              style={[styles.manageBtn, subscriptionLoading && { opacity: 0.5 }]}
              onPress={handleManageSubscription}
              disabled={subscriptionLoading}
              accessibilityRole="button"
              accessibilityLabel="Manage subscription"
            >
              <Text style={styles.manageBtnText}>
                {subscriptionLoading ? "Opening…" : "Manage subscription"}
              </Text>
            </TouchableOpacity>
          ) : userRole === "PRO" ? (
            <>
              <TouchableOpacity
                style={[styles.manageBtn, subscriptionLoading && { opacity: 0.5 }]}
                onPress={handleManageSubscription}
                disabled={subscriptionLoading}
                accessibilityRole="button"
                accessibilityLabel="Manage subscription"
              >
                <Text style={styles.manageBtnText}>
                  {subscriptionLoading ? "Opening…" : "Manage subscription"}
                </Text>
              </TouchableOpacity>
              {eliteUpgradePackage && (
                <PurchaseButton
                  purchasePackage={eliteUpgradePackage}
                  accentColor={accentColor}
                  purchaseLoading={purchaseLoading}
                  onPress={() => handlePurchase(eliteUpgradePackage)}
                  labelOverride="Upgrade to ELITE"
                />
              )}
            </>
          ) : offeringsLoading ? (
            <Text style={styles.subscriptionNote}>Loading plans from the App Store…</Text>
          ) : offerings?.availablePackages.length ? (
            offerings.availablePackages.map(purchasePackage => (
              <PurchaseButton
                key={purchasePackage.identifier}
                purchasePackage={purchasePackage}
                accentColor={accentColor}
                purchaseLoading={purchaseLoading}
                onPress={() => handlePurchase(purchasePackage)}
              />
            ))
          ) : (
            <>
              {Object.entries(PLAN_DETAILS).map(([planTier, plan]) => (
                <TouchableOpacity
                  key={planTier}
                  style={[styles.upgradeBtn, { borderColor: accentColor + "40" }]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    loadOfferings({ announceFailure: true });
                  }}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`${planTier}, ${plan.price}. Tap to retry loading plans.`}
                >
                  <View style={styles.planRow}>
                    <Text style={[styles.upgradeBtnText, { color: accentColor }]}>{planTier}</Text>
                    <Text style={[styles.upgradePriceText, { color: accentColor + "99" }]}>{plan.price}</Text>
                  </View>
                  <Text style={styles.planPerks}>{plan.perks}</Text>
                </TouchableOpacity>
              ))}
              {offeringsError && (
                <Text style={styles.subscriptionNote}>
                  Couldn't reach the App Store. Tap a plan to try again.
                </Text>
              )}
            </>
          )}

          <AppButton
            label="Restore purchases"
            variant="quiet"
            loading={restoring}
            disabled={purchaseLoading}
            accessibilityHint="Turns on a plan you have already paid for with this Apple ID"
            onPress={handleRestore}
          />

          <Text style={styles.subscriptionNote}>{BILLING_DISCLOSURE}</Text>

          <View style={styles.legalLinkRow}>
            {LEGAL_LINKS.map((legalLink, linkIndex) => (
              <React.Fragment key={legalLink.screen}>
                {linkIndex > 0 && <Text style={styles.legalSeparator}>·</Text>}
                <TouchableOpacity
                  onPress={() => {
                    Haptics.selectionAsync();
                    navigation.navigate(legalLink.screen);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={legalLink.label}
                >
                  <Text style={[styles.legalLink, { color: accentColor }]}>{legalLink.label}</Text>
                </TouchableOpacity>
              </React.Fragment>
            ))}
          </View>
        </View>

        {/* Neural Clock */}
        <View
          ref={onboardingRefs.neuralClock}
          style={styles.card}
          onLayout={event => { onboardingRefs.neuralClockY.current = event.nativeEvent.layout.y; }}
        >
          <Text style={styles.cardTitle}>Neural Clock</Text>
          <View style={[styles.statusBadge, isRedZone && { borderColor: COLORS.red + "55" }]}>
            <View style={[styles.statusDot, { backgroundColor: isRedZone ? COLORS.red : COLORS.green }]} />
            <Text style={styles.statusText}>
              {isRedZone ? "Red Zone active, rewards halved until 5AM" : "Rewards shift with the time of day"}
            </Text>
          </View>
          {CLOCK_ROWS.map(clockWindow => (
            <ClockRow key={clockWindow.time} {...clockWindow} />
          ))}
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

        <View style={styles.versionBadge}>
          <Text style={styles.versionText}>v{Constants.expoConfig?.version ?? "1.7.0"}</Text>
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

// One Neural Clock window: when, what it is called (in its color), and what it does.
/** @param {{ time: string, name: string, effect: string, color: string }} props */
function ClockRow({ time, name, effect, color }) {
  return (
    <View style={clockStyles.row} accessible accessibilityLabel={`${time}, ${name}, ${effect}`}>
      <Text style={clockStyles.time}>{time}</Text>
      <Text style={[clockStyles.name, { color }]}>{name}</Text>
      <Text style={clockStyles.effect}>{effect}</Text>
    </View>
  );
}

const clockStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.04)",
  },
  time:   { width: 92, color: "rgba(255,255,255,0.55)", fontSize: 11, fontFamily: FONTS.monoBold, letterSpacing: 0.5 },
  name:   { flex: 1, fontSize: 13, fontFamily: FONTS.bold },
  effect: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONTS.monoBold },
});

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
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
    marginBottom: 4,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { color: COLORS.textMuted, fontSize: 12, flex: 1 },
  subscriptionTierRow: {
    flexDirection:  "row",
    justifyContent: "space-between",
    alignItems:     "center",
    paddingVertical: 8,
    borderTopWidth:  1,
    borderTopColor:  "rgba(255,255,255,0.04)",
  },
  subscriptionTierLabel: {
    color:         "rgba(255,255,255,0.55)",
    fontSize:      11,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  subscriptionTierValue: {
    fontSize:   12,
    fontFamily: FONTS.semiBold,
    letterSpacing: 1,
  },
  subscriptionNote: {
    color:      "rgba(255,255,255,0.55)",
    fontSize:   12,
    lineHeight: 18,
    marginTop:  4,
  },
  upgradeBtn: {
    borderWidth:       1,
    borderRadius:      10,
    paddingVertical:   12,
    paddingHorizontal: 16,
    alignItems:        "flex-start",
    marginTop:         8,
    backgroundColor:   "rgba(255,255,255,0.03)",
  },
  upgradeBtnText: {
    fontSize:   13,
    fontFamily: FONTS.semiBold,
    letterSpacing: 0.3,
  },
  upgradePriceText: {
    fontSize:   11,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    marginTop:  2,
  },
  manageBtn: {
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.15)",
    borderRadius:      10,
    paddingVertical:   12,
    paddingHorizontal: 16,
    alignItems:        "center",
    marginTop:         8,
    backgroundColor:   "rgba(255,255,255,0.04)",
  },
  manageBtnText: {
    color:      "rgba(255,255,255,0.7)",
    fontSize:   13,
    fontFamily: FONTS.semiBold,
    letterSpacing: 0.3,
  },
  planRow: {
    flexDirection:  "row",
    justifyContent: "space-between",
    alignItems:     "center",
    width:          "100%",
  },
  planPerks: {
    color:      "rgba(255,255,255,0.55)",
    fontSize:   11,
    fontFamily: FONTS.regular,
    marginTop:  4,
  },
  legalLinkRow: {
    flexDirection:  "row",
    flexWrap:       "wrap",
    justifyContent: "center",
    alignItems:     "center",
    gap:            8,
    marginTop:      8,
  },
  legalLink:      { fontSize: 12, fontFamily: FONTS.semiBold },
  legalSeparator: { color: "rgba(255,255,255,0.55)", fontSize: 12 },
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
