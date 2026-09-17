import { Platform } from "react-native";

// react-native-widget-extension's default export calls requireNativeModule()
// at import time, which throws immediately on any platform where the native
// module isn't registered — Android, and anywhere the module failed to link.
// A static top-level import would crash the whole bundle there, so it's loaded
// lazily behind a platform check and a try/catch instead.
let widgetModule = null;
if (Platform.OS === "ios") {
  try {
    widgetModule = require("react-native-widget-extension");
  } catch (err) {
    console.warn("[liveActivity] widget module unavailable:", err?.message);
  }
}

// Only one Live Activity is ever shown at a time, mirroring the Dashboard's own
// convention of treating contracts[0] as the featured session even when several
// are running — the native module has no concept of multiple concurrent
// activities, so this keeps the JS side from asking it to do something it can't.
export function beginSessionActivity({ taskId, title, skillName, durationMinutes }) {
  if (!widgetModule) return;
  try {
    widgetModule.startActivity(String(taskId), title, skillName, Math.round(durationMinutes * 60));
  } catch (err) {
    console.warn("[liveActivity] startActivity failed:", err?.message);
  }
}

export function endSessionActivity() {
  if (!widgetModule) return;
  try {
    widgetModule.endActivity();
  } catch (err) {
    console.warn("[liveActivity] endActivity failed:", err?.message);
  }
}

// Freezes the widget's countdown at the given remaining time and shows a
// "Paused" state instead of ticking down against a stale endTime.
export function pauseSessionActivity(remainingSeconds) {
  if (!widgetModule) return;
  try {
    widgetModule.pauseActivity(Math.max(0, Math.round(remainingSeconds)));
  } catch (err) {
    console.warn("[liveActivity] pauseActivity failed:", err?.message);
  }
}

// Reuses updateActivity — a fresh endTime with the countdown running again is
// exactly what resuming looks like from the widget's point of view.
export function resumeSessionActivity(durationSeconds) {
  if (!widgetModule) return;
  try {
    widgetModule.updateActivity(Math.max(0, Math.round(durationSeconds)));
  } catch (err) {
    console.warn("[liveActivity] resumeActivity failed:", err?.message);
  }
}

// Reads a pause/resume tap made from the Live Activity's own button, which
// can't call our API directly (no auth token in the widget extension process).
// Returns { action: "pause" | "resume", taskId, remainingSeconds } or null.
export function getPendingWidgetAction() {
  if (!widgetModule) return null;
  try {
    return widgetModule.getPendingWidgetAction() ?? null;
  } catch (err) {
    console.warn("[liveActivity] getPendingWidgetAction failed:", err?.message);
    return null;
  }
}

export function clearPendingWidgetAction() {
  if (!widgetModule) return;
  try {
    widgetModule.clearPendingWidgetAction();
  } catch (err) {
    console.warn("[liveActivity] clearPendingWidgetAction failed:", err?.message);
  }
}

// Pushes the current streak into the App Group UserDefaults the home-screen
// widget reads from, and asks WidgetKit to redraw it immediately — without this,
// the widget only ever shows its zero-value fallback, since nothing else in the
// app ever writes to that shared storage.
export function updateStreakWidget(streak) {
  if (!widgetModule) return;
  try {
    widgetModule.updateStreak(streak);
  } catch (err) {
    console.warn("[liveActivity] updateStreak failed:", err?.message);
  }
}
