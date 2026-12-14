import { Platform } from "react-native";
import { describeError } from "../utils/describeError";

// What the project's own Swift calls (Widget-Extension/Module.swift) offers. The package's
// bundled typings leave out updateStreak and type every argument loosely, so what is used
// here is written out instead.
interface WidgetModule {
  startActivity(sessionName: string, skillName: string, durationSeconds: number): void;
  endActivity(): void;
  updateStreak(streak: number): void;
}

// react-native-widget-extension's default export calls requireNativeModule()
// at import time, which throws immediately on any platform where the native
// module isn't registered — Android, and anywhere the module failed to link.
// A static top-level import would crash the whole bundle there, so it's loaded
// lazily behind a platform check and a try/catch instead.
let widgetModule: WidgetModule | null = null;
if (Platform.OS === "ios") {
  try {
    widgetModule = require("react-native-widget-extension") as WidgetModule;
  } catch (err) {
    console.warn("[liveActivity] widget module unavailable:", describeError(err));
  }
}

// Only one Live Activity is ever shown at a time, mirroring the Dashboard's own
// convention of treating contracts[0] as the featured session even when several
// are running — the native module has no concept of multiple concurrent
// activities, so this keeps the JS side from asking it to do something it can't.
export function beginSessionActivity(
  { title, skillName, durationMinutes }: { title: string; skillName: string; durationMinutes: number },
): void {
  if (!widgetModule) return;
  try {
    widgetModule.startActivity(title, skillName, Math.round(durationMinutes * 60));
  } catch (err) {
    console.warn("[liveActivity] startActivity failed:", describeError(err));
  }
}

export function endSessionActivity(): void {
  if (!widgetModule) return;
  try {
    widgetModule.endActivity();
  } catch (err) {
    console.warn("[liveActivity] endActivity failed:", describeError(err));
  }
}

// Pushes the current streak into the App Group UserDefaults the home-screen
// widget reads from, and asks WidgetKit to redraw it immediately — without this,
// the widget only ever shows its zero-value fallback, since nothing else in the
// app ever writes to that shared storage.
export function updateStreakWidget(streak: number): void {
  if (!widgetModule) return;
  try {
    widgetModule.updateStreak(streak);
  } catch (err) {
    console.warn("[liveActivity] updateStreak failed:", describeError(err));
  }
}
