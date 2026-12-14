import { useState, useEffect, useCallback } from "react";
import { Alert } from "react-native";
import * as Haptics from "expo-haptics";
import Purchases from "react-native-purchases";
import { useUser } from "../context/UserContext";
import { useTasks } from "../context/TaskContext";
import { syncSubscription } from "../services/api";
import { planFromCustomerInfo, planPeriod, describePurchaseError, confirmPlanWithServer } from "../utils/subscription";

export function resolvePlanTier(purchasePackage) {
  const packageDescriptor = `${purchasePackage.identifier ?? ""} ${purchasePackage.product?.identifier ?? ""} ${purchasePackage.product?.title ?? ""}`.toUpperCase();
  if (packageDescriptor.includes("ELITE")) return "ELITE";
  if (packageDescriptor.includes("PRO"))   return "PRO";
  return null;
}

/** Everything the App Store side of "Your plan" needs: the catalog, buying, restoring, managing. */
export function usePlanPurchases() {
  const { user, fetchUser, refreshToken, showPurchasedPlan, showPlanMoment } = useUser();
  const { addNotification } = useTasks();
  const [offerings,        setOfferings]        = useState(null);
  const [offeringsLoading, setOfferingsLoading] = useState(false);
  const [offeringsError,   setOfferingsError]   = useState(false);
  const [purchaseLoading,  setPurchaseLoading]  = useState(false);
  const [restoring,        setRestoring]        = useState(false);
  const [managing,         setManaging]         = useState(false);

  const userRole = user?.role ?? "FREE";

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
        console.warn("[Plan] RevenueCat returned no current offering with packages");
        if (announceFailure) {
          Alert.alert("Plans unavailable", "Couldn't load subscription plans from the App Store. Please try again in a moment.");
        }
      }
    } catch (offeringsFetchError) {
      setOfferingsError(true);
      console.warn("[Plan] getOfferings failed:", offeringsFetchError?.message);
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
      console.warn("[Plan] plan sync failed:", syncError?.message);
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

  const buy = async (purchasePackage) => {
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
      if (!problem) {
        addNotification({ type: "info", message: "Nothing was charged" });
        return;
      }
      if (problem.kind !== "pending") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(problem.title, problem.message);
    } finally {
      setPurchaseLoading(false);
    }
  };

  const restore = async () => {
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

  const manage = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setManaging(true);
    try {
      await Purchases.showManageSubscriptions();
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", "Could not open subscription management. Please try again.");
    } finally {
      setManaging(false);
    }
  };

  const packageFor = role => offerings?.availablePackages.find(purchasePackage => resolvePlanTier(purchasePackage) === role) ?? null;

  return {
    userRole, packageFor, offeringsLoading, offeringsError, purchaseLoading, restoring, managing,
    loadOfferings, buy, restore, manage,
  };
}
