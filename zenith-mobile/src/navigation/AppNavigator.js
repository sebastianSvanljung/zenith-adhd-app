import React, { useState, useEffect, useRef, useCallback } from "react";
import { View, StyleSheet } from "react-native";
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useAuth } from "@clerk/clerk-expo";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { FONTS } from "../constants/fonts";
import { Ionicons } from "@expo/vector-icons";

import AuthScreen           from "../screens/AuthScreen";
import DashboardScreen      from "../screens/DashboardScreen";
import ShopScreen           from "../screens/ShopScreen";
import ArchivesScreen       from "../screens/ArchivesScreen";
import SettingsScreen       from "../screens/SettingsScreen";
import SessionScreen        from "../screens/SessionScreen";
import RewardDebugScreen    from "../screens/RewardDebugScreen";
import AchievementsScreen   from "../screens/AchievementsScreen";
import MoreScreen           from "../screens/MoreScreen";
import LeaderboardScreen    from "../screens/LeaderboardScreen";
import FriendsScreen        from "../screens/FriendsScreen";
import FocusTogetherScreen  from "../screens/FocusTogetherScreen";
import ScheduleFocusSessionScreen from "../screens/ScheduleFocusSessionScreen";
import InsightsScreen       from "../screens/InsightsScreen";
import PlanScreen           from "../screens/PlanScreen";
import NeuralClockScreen    from "../screens/NeuralClockScreen";
import WeeklyRecapScreen    from "../screens/WeeklyRecapScreen";
import ReleaseNotesScreen   from "../screens/ReleaseNotesScreen";
import PrivacyScreen        from "../screens/PrivacyScreen";
import TermsScreen          from "../screens/TermsScreen";
import RefundScreen         from "../screens/RefundScreen";
import SolarBackdrop        from "../components/SolarBackdrop";
import NotificationToast    from "../components/NotificationToast";
import LoadingScreen        from "../components/LoadingScreen";
import { useLaunchVeil }    from "../hooks/useLaunchVeil";
import PlanMoment           from "../components/PlanMoment";
import OnboardingModal, { ONBOARDING_KEY } from "../components/OnboardingModal";
import WhatsNewModal        from "../components/WhatsNewModal";
import LeaderboardWinCinematic from "../components/LeaderboardWinCinematic";
import { LATEST_WHATS_NEW_VERSION, WHATS_NEW_KEY, whatsNewFor } from "../constants/whatsNew";
import { acknowledgeLeaderboardWin, markOnboardingComplete } from "../services/api";
import { useTheme }         from "../context/ThemeContext";
import { COLORS }           from "../constants/colors";
import { useTasks }         from "../context/TaskContext";
import { useUser }          from "../context/UserContext";
import { ScheduledSessionProvider } from "../context/ScheduledSessionContext";
import { SocialProvider, useSocial } from "../context/SocialContext";

// Lets OnboardingModal navigate without needing a navigation prop — it's mounted at the root, above every
// tab, so it isn't a screen inside any Navigator and has no such prop of its own.
/** @type {import("@react-navigation/native").NavigationContainerRefWithCurrent<import("@react-navigation/native").ParamListBase>} */
const navigationRef = createNavigationContainerRef();

// Per-theme dark base that tints the navbar glass —
// matched to each theme's night sky top color at ~72% opacity
// Per-theme dark base that tints the navbar glass
const TAB_BAR_BG = {
  default:  "rgba(19,10,48,0.72)",
  neon:     "rgba(5,1,8,0.72)",
  arctic:   "rgba(6,14,30,0.72)",
  solar:    "rgba(26,9,0,0.72)",
  nebula:   "rgba(4,0,14,0.72)",
  obsidian: "rgba(0,0,0,0.72)",
  ember:    "rgba(13,13,18,0.72)",
};
const DEFAULT_NAV_BG = "rgba(9,12,19,0.72)";

function TabBarBackground() {
  const { activeTheme } = useTheme() || {};
  return (
    <View
      style={{
        position:        "absolute",
        top:             0,
        left:            0,
        width:           "100%",
        height:          "100%",
        backgroundColor: TAB_BAR_BG[activeTheme] ?? DEFAULT_NAV_BG,
      }}
    />
  );
}

const Stack = createNativeStackNavigator();
const Tab   = createBottomTabNavigator();

// Override React Navigation's default white theme with Zenith's dark palette.
// Without this, NavigationContainer paints everything white behind our solar backdrop.
const ZenithTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    background:   "transparent",
    card:         "rgba(9,12,19,0.92)",
    text:         COLORS.text,
    border:       COLORS.border,
    primary:      COLORS.accent,
    notification: COLORS.accent,
  },
};

const stackOpts = {
  headerShown: false,
  contentStyle: { backgroundColor: "transparent" },
  cardStyle:    { backgroundColor: "transparent" },
};

function AuthStack() {
  return (
    <Stack.Navigator id={undefined} screenOptions={stackOpts}>
      <Stack.Screen name="Auth" component={AuthScreen} />
    </Stack.Navigator>
  );
}

// Settings, Achievements and History all check in occasionally rather than
// every session, so they live behind one "More" tab instead of each holding
// their own slot on a bottom bar that was already at the usual 5-tab ceiling.
function MoreStack() {
  return (
    <Stack.Navigator id={undefined} screenOptions={stackOpts}>
      <Stack.Screen name="MoreMain"     component={MoreScreen} />
      <Stack.Screen name="Leaderboard"  component={LeaderboardScreen} />
      <Stack.Screen name="Friends"      component={FriendsScreen} />
      <Stack.Screen name="Awards"       component={AchievementsScreen} />
      <Stack.Screen name="History"      component={ArchivesScreen} />
      <Stack.Screen name="FocusTogether" component={FocusTogetherScreen} />
      <Stack.Screen name="ScheduleFocusSession" component={ScheduleFocusSessionScreen} />
      <Stack.Screen name="Insights"     component={InsightsScreen} />
      <Stack.Screen name="WeeklyRecap"  component={WeeklyRecapScreen} />
      <Stack.Screen name="Settings"     component={SettingsScreen} />
      <Stack.Screen name="Plan"         component={PlanScreen} />
      <Stack.Screen name="NeuralClock"  component={NeuralClockScreen} />
      <Stack.Screen name="ReleaseNotes" component={ReleaseNotesScreen} />
      <Stack.Screen name="Privacy"      component={PrivacyScreen} />
      <Stack.Screen name="Terms"        component={TermsScreen} />
      <Stack.Screen name="Refund"       component={RefundScreen} />
    </Stack.Navigator>
  );
}

function AppTabs() {
  const { accentColor } = useTheme();
  const { achievementsUnseen, releaseNotesUnseen } = useUser() || {};
  const { hasWaiting } = useSocial() || {};
  return (
    <Tab.Navigator
      id={undefined}
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneContainerStyle: { backgroundColor: "transparent" },
        tabBarBackground: () => <TabBarBackground />,
        tabBarStyle: {
          backgroundColor: "transparent",
          borderTopColor:  "rgba(255,255,255,0.08)",
          borderTopWidth:  1,
        },
        tabBarActiveTintColor:   accentColor,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarLabelStyle: { fontSize: 11, marginBottom: 2, fontFamily: FONTS.semiBold, letterSpacing: 0.5 },
        tabBarIcon: ({ focused, color, size }) => {
          const icons = {
            Home: focused ? "home"       : "home-outline",
            Shop: focused ? "storefront" : "storefront-outline",
            More: focused ? "menu"       : "menu-outline",
          };
          return <Ionicons name={icons[route.name]} size={size - 2} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={DashboardScreen} />
      <Tab.Screen name="Shop" component={ShopScreen} />
      <Tab.Screen
        name="More"
        component={MoreStack}
        options={{
          // Dot only — a count would imply a to-do list rather than a reward.
          // Lights for anything new inside: unseen achievements, a new version's
          // release notes, or a friend request or session invite waiting on you.
          tabBarBadge: (achievementsUnseen || releaseNotesUnseen || hasWaiting) ? "" : undefined,
          tabBarBadgeStyle: { backgroundColor: accentColor, minWidth: 10, maxHeight: 10, borderRadius: 5 },
        }}
      />
    </Tab.Navigator>
  );
}

function RootStack() {
  const { user, fetchUser, refreshToken } = useUser() || {};
  const { contracts, notifications, dismissNotification, handleComplete, handleAbort, handlePause, handleResume } = useTasks();
  const activeContract = contracts?.[0] ?? null;

  // The win itself happens server-side, on a schedule, independent of the app
  // being open — so unlike every other celebration (loot, level-up, Prestige),
  // there's no API response to hook this to. Discovered instead via a field on
  // the user object (cleared server-side once acknowledged), checked whenever
  // the app fetches it.
  const handleDismissLeaderboardWin = async () => {
    try {
      await refreshToken();
      await acknowledgeLeaderboardWin();
    } catch {
      // Best-effort — worst case it shows again next time the user object refreshes
    }
    fetchUser?.();
  };

  // Show onboarding once per new user, or the "what's new" card once per update for returning
  // users — never both. New users already get the current feature set via onboarding, so a
  // redundant "what's new" popup right after would be noise, not signal. Sequenced in one
  // effect (not two separate ones) to avoid a race between the onboarding-seen read and the
  // whats-new-seen write for brand-new users.
  // Lives here (not on DashboardScreen) so the overlay it drives can stay visible across tab
  // switches — see the OnboardingModal import above for why.
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [whatsNew,       setWhatsNew]       = useState(null);
  const showWhatsNew = whatsNew !== null;
  const introChecked = useRef(false);
  useEffect(() => {
    if (!user?.external_id || introChecked.current) return;
    introChecked.current = true;
    (async () => {
      // Seen on either side counts: the phone remembers it instantly, the account
      // remembers it across reinstalls and new devices. Whichever side is missing
      // it gets filled in, which also repairs accounts from before the server
      // side was recorded.
      const seenOnDevice = Boolean(await AsyncStorage.getItem(ONBOARDING_KEY(user.external_id)));
      const seenOnAccount = user.has_seen_onboarding === true;
      if (seenOnDevice && !seenOnAccount) refreshToken().then(markOnboardingComplete).catch(() => {});
      if (seenOnAccount && !seenOnDevice) AsyncStorage.setItem(ONBOARDING_KEY(user.external_id), "1").catch(() => {});

      if (!seenOnDevice && !seenOnAccount) {
        setShowOnboarding(true);
        await AsyncStorage.setItem(WHATS_NEW_KEY, LATEST_WHATS_NEW_VERSION);
        return;
      }

      // Everyone past onboarding lands here, so this is what tells them about
      // the versions they have not seen yet. Only recorded as seen when they
      // close the card, so an app killed mid-way shows it again next launch.
      const news = whatsNewFor(await AsyncStorage.getItem(WHATS_NEW_KEY));
      if (news) setWhatsNew(news);
    })();
  }, [user?.external_id]);

  const closeWhatsNew = () => {
    setWhatsNew(null);
    AsyncStorage.setItem(WHATS_NEW_KEY, LATEST_WHATS_NEW_VERSION).catch(() => {});
  };
  const openReleaseNotes = () => {
    closeWhatsNew();
    if (navigationRef.isReady()) navigationRef.navigate(RELEASE_NOTES_SCREEN.name, RELEASE_NOTES_SCREEN.params);
  };

  return (
    <>
      {/* Held back while onboarding or What's New is on screen: a session that starts
          by itself opens full screen and could get stuck behind them. */}
      <ScheduledSessionProvider paused={showOnboarding || showWhatsNew}>
        <SocialProvider>
          <Stack.Navigator id={undefined} screenOptions={stackOpts}>
            <Stack.Screen name="Tabs"           component={AppTabs} />
            {__DEV__ && <Stack.Screen name="RewardDebug" component={RewardDebugScreen} />}
          </Stack.Navigator>
        </SocialProvider>
      </ScheduledSessionProvider>

      <NotificationToast notifications={notifications} onDismiss={dismissNotification} />

      <OnboardingModal
        visible={showOnboarding}
        userId={user?.external_id}
        onClose={() => setShowOnboarding(false)}
        navigation={navigationRef}
      />

      <WhatsNewModal
        visible={showWhatsNew}
        release={whatsNew?.release}
        missedCount={whatsNew?.missedCount}
        onClose={closeWhatsNew}
        onSeeAll={openReleaseNotes}
      />

      {/* Gated behind onboarding/what's-new so at most one celebratory modal
          ever competes for the screen on a given app open — an unseen win
          just waits and shows up the next time the user object refreshes. */}
      {!showOnboarding && !showWhatsNew && user?.unseen_leaderboard_win && (
        <LeaderboardWinCinematic
          credits={user.unseen_leaderboard_win.credits}
          activeDays={user.unseen_leaderboard_win.active_days}
          onDismiss={handleDismissLeaderboardWin}
        />
      )}

      {/* Full-screen session takeover — floats above everything when a session is running.
          A plain View, not a Modal: Modal's `visible` prop bridges to a real native
          presentation call (a separate UIViewController on iOS), which isn't synchronized
          with the JS thread's own paint — so even with animationType="none" the Dashboard's
          already-updated ContractCard could still show through for a frame or two while the
          native side caught up. A same-tree View mounts in the exact commit that
          activeContract changes, with nothing to lag behind. SessionScreen still owns its
          own entrance (the fade/scale-in), the same way LevelUpModal/LeaderboardWinCinematic/
          PrestigeCinematic already do theirs. */}
      {activeContract && (
        <View style={StyleSheet.absoluteFill}>
          <SolarBackdrop>
            <SessionScreen
              key={activeContract.id}
              contract={activeContract}
              onComplete={handleComplete}
              onAbort={handleAbort}
              onPause={handlePause}
              onResume={handleResume}
            />
            <NotificationToast notifications={notifications} onDismiss={dismissNotification} announce={false} />
          </SolarBackdrop>
        </View>
      )}

      {/* Last, so a plan just bought is confirmed above the tab bar and a running session. */}
      <PlanMoment
        sessionRunning={Boolean(activeContract)}
        onStart={() => { if (navigationRef.isReady()) navigationRef.navigate(HOME_TAB.name, HOME_TAB.params); }}
      />
    </>
  );
}

// The reminders and the "it's time" ping are about starting, and the session's card
// is on the Dashboard. An invite or an acceptance is about the schedule, which lives
// on the Focus Together screen.
const DASHBOARD_NOTIFICATIONS = new Set([
  "focus_together_reminder", "focus_together_start", "focus_together_rerolled",
]);
const HOME_TAB = { name: "Tabs", params: { screen: "Home" } };
const FOCUS_TOGETHER_SCREEN = { name: "More", params: { screen: "FocusTogether", initial: false } };
const RELEASE_NOTES_SCREEN = { name: "More", params: { screen: "ReleaseNotes", initial: false } };

export default function AppNavigator() {
  const { isSignedIn, isLoaded, signOut } = useAuth();
  const { authChecked, user, loadError, retryLoadUser } = useUser() || {};

  // Tapping a Focus Together notification opens the Dashboard (reminders, "it's time")
  // or the Focus Together screen (invites); the Sunday weekly-summary notification opens
  // the Weekly Recap screen instead of just dismissing into whatever the app happened to
  // already be showing. On a cold launch the tap arrives before the app is signed in and
  // its navigator exists, so the destination waits until both are ready.
  const lastNotificationResponse = Notifications.useLastNotificationResponse();
  const handledNotificationId = useRef(null);
  const pendingScreen = useRef(null);
  const canNavigate = Boolean(isSignedIn && authChecked && user);
  const canNavigateRef = useRef(false);
  canNavigateRef.current = canNavigate;

  const openPendingScreen = useCallback(() => {
    const destination = pendingScreen.current;
    if (!destination || !canNavigateRef.current || !navigationRef.isReady()) return;
    navigationRef.navigate(destination.name, destination.params);
    pendingScreen.current = null;
  }, []);

  useEffect(() => {
    const request = lastNotificationResponse?.notification?.request;
    const type = request?.content?.data?.type;
    if (typeof type !== "string") return;
    if (handledNotificationId.current === request.identifier) return;

    if (type.startsWith("focus_together_")) {
      handledNotificationId.current = request.identifier;
      pendingScreen.current = DASHBOARD_NOTIFICATIONS.has(type) ? HOME_TAB : FOCUS_TOGETHER_SCREEN;
    } else {
      return;
    }
    openPendingScreen();
  }, [lastNotificationResponse, openPendingScreen]);

  useEffect(() => {
    if (canNavigate) openPendingScreen();
  }, [canNavigate, openPendingScreen]);

  // Clerk resolving its cached token isn't proof the session still holds: wait for UserContext
  // to confirm it against the server before showing the app. Without this, a stale-but-locally-
  // cached session flashes the full Dashboard before anything has actually been verified.
  //
  // Signed in and checked, but the person's data never arrived (offline, server trouble, a
  // suspended account): say so and offer a way forward, rather than showing an empty Dashboard.
  const waitingForSession = !isLoaded || Boolean(isSignedIn && !authChecked);
  const sessionFailed     = !waitingForSession && Boolean(isSignedIn && !user);
  const appReady          = !waitingForSession && !sessionFailed;

  // When the app is ready the launch screen is not replaced: the same screen stays on top for
  // a moment, finishes and melts away. Swapping it for a copy would show the bare app for a frame.
  const launchLeaving = useLaunchVeil(!appReady);
  const showLaunchScreen = !appReady || launchLeaving;

  return (
    <View style={{ flex: 1 }}>
      {appReady && (
        <SolarBackdrop>
          <NavigationContainer ref={navigationRef} theme={ZenithTheme} onReady={openPendingScreen}>
            {isSignedIn ? <RootStack /> : <AuthStack />}
          </NavigationContainer>
        </SolarBackdrop>
      )}
      <View style={StyleSheet.absoluteFill} pointerEvents={appReady ? "none" : "auto"}>
        {showLaunchScreen && (
          <LoadingScreen
            leaving={appReady}
            error={sessionFailed ? (loadError ?? { kind: "failed" }) : null}
            onRetry={retryLoadUser}
            onSignOut={() => signOut()}
          />
        )}
      </View>
    </View>
  );
}
