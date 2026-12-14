import "react-native-gesture-handler";
import React, { useEffect, useRef } from "react";
import { Platform, Animated } from "react-native";
import Constants from "expo-constants";
import Purchases from "react-native-purchases";
import * as SplashScreen from "expo-splash-screen";
import { requestNotificationPermissions, scheduleNotifications } from "./src/services/notifications";
import { reportClientError } from "./src/services/api";
import { watchForExpiredBlocks } from "./src/services/deepFocus";
import { ClerkProvider } from "@clerk/clerk-expo";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import { useReducedMotion } from "./src/hooks/useReducedMotion";
import { useFonts,
  Inter_400Regular,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from "@expo-google-fonts/inter";
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import { UserProvider } from "./src/context/UserContext";
import { TaskProvider, useTasks } from "./src/context/TaskContext";
import { ThemeProvider } from "./src/context/ThemeContext";
import AppNavigator from "./src/navigation/AppNavigator";
import LevelUpModal      from "./src/components/LevelUpModal";
import PrestigeCinematic from "./src/components/PrestigeCinematic";
import PrestigeHost      from "./src/components/PrestigeHost";
import LoadingScreen     from "./src/components/LoadingScreen";
import ErrorBoundary     from "./src/components/ErrorBoundary";

const tokenCache = {
  async getToken(key) {
    try { return await SecureStore.getItemAsync(key); }
    catch { return null; }
  },
  async saveToken(key, value) {
    try { await SecureStore.setItemAsync(key, value); }
    catch {}
  },
};

const CLERK_KEY        = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
const REVENUECAT_KEY   = process.env.EXPO_PUBLIC_REVENUECAT_KEY;

// Must run in global scope, not inside a component — per Expo's own docs,
// calling this too late (e.g. inside App()) risks the native splash already
// having auto-hidden by the time it runs. fade is iOS-only; Android just
// hides instantly as before, same as it already does.
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 400, fade: true });

// Fades in once mounted, rather than the real app hard-cutting in the instant
// fonts finish loading. Separate component (not inline in App()) so its
// useEffect fires fresh exactly when this content first replaces LoadingScreen.
function AppContent({ children }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    SplashScreen.hideAsync();
    if (reduceMotion) { opacity.setValue(1); return; }
    Animated.timing(opacity, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  return <Animated.View style={{ flex: 1, opacity }}>{children}</Animated.View>;
}

function Overlays() {
  const { levelUpData, dismissLevelUp, prestigeData, setPrestigeData, prestigeFromCelebration } = useTasks();

  return (
    <>
      <LevelUpModal
        data={levelUpData}
        onDismiss={dismissLevelUp}
        onPrestigeNow={prestigeFromCelebration}
      />
      <PrestigeHost />
      <PrestigeCinematic
        skillName={prestigeData?.skillName}
        prestigeLevel={prestigeData?.prestigeLevel}
        creditReward={prestigeData?.creditReward}
        redzoneImmunity={prestigeData?.redzoneImmunity}
        achievements={prestigeData?.achievements}
        onDismiss={() => setPrestigeData(null)}
      />
    </>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    JetBrainsMono_400Regular,
    JetBrainsMono_700Bold,
  });

  useEffect(() => watchForExpiredBlocks(), []);

  useEffect(() => {
    if (REVENUECAT_KEY) {
      try { Purchases.configure({ apiKey: REVENUECAT_KEY }); } catch {}
    }
    requestNotificationPermissions().then(granted => {
      if (granted) scheduleNotifications();
    });

    // Catches JS exceptions that escape everywhere else — event handlers, async
    // callbacks — which a React error boundary cannot see (it only catches
    // errors thrown during rendering). Reports first, then always defers to the
    // platform's own previous handler so React Native's normal crash/reload
    // behavior is preserved, not silently swallowed.
    const previousHandler = global.ErrorUtils?.getGlobalHandler?.();
    global.ErrorUtils?.setGlobalHandler?.((error, isFatal) => {
      reportClientError({
        message:    error?.message ?? "Unknown error",
        stack:      error?.stack,
        platform:   Platform.OS,
        screen:     isFatal ? "fatal_js_error" : "js_error",
        appVersion: Constants.expoConfig?.version,
      });
      previousHandler?.(error, isFatal);
    });
  }, []);

  if (!fontsLoaded && !fontError) return <LoadingScreen idle />;

  return (
    <AppContent>
      <ErrorBoundary>
        <ClerkProvider publishableKey={CLERK_KEY} tokenCache={tokenCache}>
          <StatusBar style="light" />
          <ThemeProvider>
            <UserProvider>
              <TaskProvider>
                <AppNavigator />
                <Overlays />
              </TaskProvider>
            </UserProvider>
          </ThemeProvider>
        </ClerkProvider>
      </ErrorBoundary>
    </AppContent>
  );
}
