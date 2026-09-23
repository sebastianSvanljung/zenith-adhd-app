import React, { createContext, useState, useEffect, useContext, useCallback } from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useAuth } from "@clerk/clerk-expo";
import { fetchUser, createUser, setAuthToken, syncSubscription } from "../services/api";
import { registerPushToken } from "../services/notifications";
import { updateStreakWidget } from "../services/liveActivity";
import Purchases from "react-native-purchases";

const REVENUECAT_KEY = process.env.EXPO_PUBLIC_REVENUECAT_KEY;

// Drives the dot on the Achievements tab. Kept here rather than derived from an
// API count so the badge costs no extra request — session completion already
// tells us when something unlocked.
const ACHIEVEMENTS_UNSEEN_KEY = "zenith_achievements_unseen";

// Drives the dot on More > Release Notes. Stores the last app version the
// user actually opened Release Notes for (or the version they were already
// on at first launch, so a fresh install never pings for its own version);
// any later version bump that doesn't match it means there's something new
// to read.
const RELEASE_NOTES_SEEN_VERSION_KEY = "zenith_release_notes_seen_version";

const UserContext = createContext(null);

export function UserProvider({ children }) {
  const { isLoaded, isSignedIn, getToken, userId, signOut } = useAuth();
  const [user, setUser] = useState(null);
  // The id of the user whose session the server has confirmed — Clerk's
  // isSignedIn only reflects a cached local token, not proof the backend still
  // accepts it. Kept as an id rather than a true/false flag so "checked" can be
  // worked out from who is signed in right now (authChecked, below) and is never
  // stale for a frame when the signed-in user changes.
  const [checkedUserId, setCheckedUserId] = useState(null);
  // Set when loading the user's data failed; { kind: "failed" | "banned", message? }.
  const [loadError, setLoadError] = useState(null);
  const [restoringPurchases, setRestoringPurchases] = useState(false);
  const [achievementsUnseen, setAchievementsUnseen] = useState(false);
  const [releaseNotesUnseen, setReleaseNotesUnseen] = useState(false);

  // True once it is known who is (or is not) signed in and, if someone is, the
  // server has confirmed that same person. AppNavigator waits on this before
  // showing the app. Worked out on every render instead of stored: a stored flag
  // was still "true" from the signed-out state for one frame after Clerk finished
  // loading or someone signed in, which flashed the Dashboard before the loading
  // screen came back.
  const authChecked = isLoaded && (isSignedIn ? checkedUserId === userId : true);

  useEffect(() => {
    AsyncStorage.getItem(ACHIEVEMENTS_UNSEEN_KEY)
      .then(value => setAchievementsUnseen(value === "1"))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const currentVersion = Constants.expoConfig?.version;
    if (!currentVersion) return;
    AsyncStorage.getItem(RELEASE_NOTES_SEEN_VERSION_KEY)
      .then(seenVersion => {
        if (seenVersion === null) {
          // First launch ever — nothing new to announce relative to itself.
          AsyncStorage.setItem(RELEASE_NOTES_SEEN_VERSION_KEY, currentVersion).catch(() => {});
        } else if (seenVersion !== currentVersion) {
          setReleaseNotesUnseen(true);
        }
      })
      .catch(() => {});
  }, []);

  const markAchievementsUnseen = useCallback(() => {
    setAchievementsUnseen(true);
    AsyncStorage.setItem(ACHIEVEMENTS_UNSEEN_KEY, "1").catch(() => {});
  }, []);

  const clearAchievementsUnseen = useCallback(() => {
    setAchievementsUnseen(false);
    AsyncStorage.removeItem(ACHIEVEMENTS_UNSEEN_KEY).catch(() => {});
  }, []);

  const clearReleaseNotesUnseen = useCallback(() => {
    setReleaseNotesUnseen(false);
    const currentVersion = Constants.expoConfig?.version;
    if (currentVersion) AsyncStorage.setItem(RELEASE_NOTES_SEEN_VERSION_KEY, currentVersion).catch(() => {});
  }, []);

  // Refresh the Clerk JWT and attach it to every future axios request.
  // Clerk caches the token and only hits the network when it's close to expiry.
  const refreshToken = useCallback(async () => {
    const token = await getToken();
    setAuthToken(token);
    return token;
  }, [getToken]);

  const loadUser = useCallback(async () => {
    if (!userId) return;
    try {
      const token = await refreshToken();
      registerPushToken(token).catch(() => {});
      const res = await fetchUser(userId);
      setUser(res.data);
      setLoadError(null);
      if (REVENUECAT_KEY) Purchases.logIn(userId).catch(() => {});
    } catch (err) {
      // 404 means the user exists in Clerk but not in our DB yet — create them
      if (err.response?.status === 404) {
        try {
          await createUser();
          const res = await fetchUser(userId);
          setUser(res.data);
          setLoadError(null);
          if (REVENUECAT_KEY) Purchases.logIn(userId).catch(() => {});
        } catch (createErr) {
          console.error("[UserContext] createUser failed:", createErr.message);
          setLoadError({ kind: "failed" });
        }
      } else if (err.response?.status === 401) {
        // A 401 here is ambiguous: the session could be genuinely revoked, or
        // the token could have simply expired in transit — Clerk's session JWTs
        // are short-lived by design, and a network delay or the app being
        // backgrounded between minting the token and the request reaching the
        // server is enough to make it stale by the time it's checked. Force a
        // guaranteed-fresh token (skipCache bypasses the same cache that handed
        // us the now-expired one) and retry once before concluding the session
        // is actually invalid — a single transient expiry shouldn't sign
        // someone out of the app entirely.
        try {
          const freshToken = await getToken({ skipCache: true });
          setAuthToken(freshToken);
          const retryRes = await fetchUser(userId);
          setUser(retryRes.data);
          setLoadError(null);
          if (REVENUECAT_KEY) Purchases.logIn(userId).catch(() => {});
          return;
        } catch (retryErr) {
          if (retryErr.response?.status !== 401) {
            console.error("[UserContext] retry after expired token failed:", retryErr.message);
            setLoadError({ kind: "failed" });
            return;
          }
          // Still 401 on a guaranteed-fresh token — the session really is invalid.
        }
        console.warn("[UserContext] Server rejected session token even after refresh, signing out.");
        setAuthToken(null);
        await signOut().catch(() => {});
      } else {
        console.error("[UserContext] loadUser failed:", err.message);
        // A banned account gets a 403 with a reason; anything else (offline, server error) is retryable.
        const isBanned = err.response?.data?.error === "USER_BANNED";
        setLoadError(isBanned ? { kind: "banned", message: err.response.data.reason } : { kind: "failed" });
      }
    }
  }, [userId, refreshToken, signOut, getToken]);

  useEffect(() => {
    // Until Clerk has loaded, "not signed in" just means "don't know yet".
    if (!isLoaded) return;

    if (isSignedIn && userId) {
      // The cleanup marks this run stale if the signed-in user changes before it
      // finishes, so a slow load for one account can't confirm the next one.
      let stale = false;
      loadUser().finally(() => { if (!stale) setCheckedUserId(userId); });
      return () => { stale = true; };
    }

    setUser(null);
    setAuthToken(null);
    setLoadError(null);
    setCheckedUserId(null);
  }, [isLoaded, isSignedIn, userId]);

  // "Try again" on the failed-load screen: back to the loading state, then check again.
  const retryLoadUser = useCallback(() => {
    setCheckedUserId(null);
    loadUser().finally(() => setCheckedUserId(userId));
  }, [loadUser, userId]);

  // Keeps the home-screen streak widget in sync with whatever the app just
  // learned — fires on every loadUser() call (launch, post-session, pull to
  // refresh) since they all flow through this same user state.
  useEffect(() => {
    if (user?.streak != null) updateStreakWidget(user.streak);
  }, [user?.streak]);

  // Re-links an existing App Store purchase to this account (reinstall, new device),
  // and also repairs a role that's drifted out of sync with what Apple actually has —
  // Purchases.restorePurchases() only confirms the entitlement on-device, it can't
  // write anything back to our database. syncSubscription() asks our server to pull
  // the confirmed state from RevenueCat directly and make it authoritative.
  const restorePurchases = useCallback(async () => {
    if (!REVENUECAT_KEY) return;
    setRestoringPurchases(true);

    try {
      await Purchases.restorePurchases();
    } catch {
      Alert.alert("Error", "Could not restore purchases. Please try again.");
      setRestoringPurchases(false);
      return;
    }

    try {
      await refreshToken();
      const syncResponse = await syncSubscription();
      const resolvedRole = syncResponse.data?.role ?? "FREE";
      await loadUser();
      if (resolvedRole === "FREE") {
        Alert.alert("Nothing to restore", "No active subscription found for this Apple ID.");
      } else {
        Alert.alert("Restored", `Your ${resolvedRole} subscription has been restored.`);
      }
    } catch {
      // Apple already confirmed the restore above — only our own sync call failed.
      // The webhook will catch the account up on its own; this just couldn't force it now.
      await loadUser();
      Alert.alert(
        "Restored, but not fully synced",
        "Apple confirmed your purchase, but we couldn't verify it with our server just now. Pull to refresh in a moment.",
      );
    } finally {
      setRestoringPurchases(false);
    }
  }, [loadUser, refreshToken]);

  return (
    <UserContext.Provider value={{
      user, fetchUser: loadUser, refreshToken, userId, authChecked, loadError, retryLoadUser,
      restorePurchases, restoringPurchases,
      achievementsUnseen, markAchievementsUnseen, clearAchievementsUnseen,
      releaseNotesUnseen, clearReleaseNotesUnseen,
    }}>
      {children}
    </UserContext.Provider>
  );
}

export const useUser = () => useContext(UserContext);
