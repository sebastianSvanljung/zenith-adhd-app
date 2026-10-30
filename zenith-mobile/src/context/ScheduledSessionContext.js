import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { useUser } from "./UserContext";
import { useTasks } from "./TaskContext";
import { fetchUpcomingFocusSessions, rerollFocusSession } from "../services/api";
import {
  DASHBOARD_LEAD_MINUTES, startTimeMs, clockOffsetMs, pickDashboardSession, findStartLock, shouldAutoStart,
} from "../utils/scheduledSession";

// One place that knows about the person's scheduled Focus Together sessions, so the
// Dashboard card, the Focus Together screen and the automatic start all see the same
// data and the same clock. The rules themselves live in utils/scheduledSession.js.

const MINUTE_MS = 60 * 1000;

// Far from any start, checking twice a minute is plenty. Close to one, the assignment
// can change (a re-roll) and the countdown matters, so it checks every 10 seconds and
// ticks the clock every second.
const SLOW_POLL_MS = 30 * 1000;
const FAST_POLL_MS = 10 * 1000;

// The partner's phone only learns a re-roll (or an invite being accepted) happened
// through this push — it never refreshes on its own from it, only from the poll above,
// which can leave the two phones showing different skills/tasks for up to 30 seconds.
// Refreshing the instant the push arrives, not just when it's tapped, closes that gap.
const REFRESH_ON_NOTIFICATION_TYPES = new Set(["focus_together_rerolled", "focus_together_accepted"]);
const TICK_MS = 1000;

// Polling and ticking speed up this long before a start: a little before the card
// appears, so it opens already up to date.
const NEAR_MINUTES = DASHBOARD_LEAD_MINUTES + 5;

// What to tell the person when a request fails: the server's own words when it gave
// any (a deliberate refusal always does), otherwise a plain fallback. Development
// builds add the raw error underneath, so a failure can be diagnosed from the phone.
function describeFailure(error) {
  const data = error.response?.data;
  if (data?.message) return data.message;
  const fallback = "Try again in a moment.";
  if (!__DEV__) return fallback;
  return `${fallback}

[dev] ${error.response?.status ?? "no response"}: ${data?.error ?? error.message}`;
}

const NOT_READY = {
  sessions: [],
  nowMs: Date.now(),
  autoStartEnabled: false,
  dashboardSession: null,
  startLock: null,
  hasActiveTask: false,
  skippedIds: [],
  startingId: null,
  rerollingId: null,
  // What the app gets outside the provider. The parameters are only here so callers
  // type-check against the real signatures.
  refresh: async () => {},
  startSession: async (session) => { void session; },
  rerollSession: async (session) => { void session; },
  skipAutoStart: (sessionId) => { void sessionId; },
};

const ScheduledSessionContext = createContext(NOT_READY);

/**
 * @param {{ paused?: boolean, children: React.ReactNode }} props
 * `paused` holds automatic starts back while something full-screen (onboarding,
 * What's New) is showing: a session's own full-screen view could get stuck behind it.
 */
export function ScheduledSessionProvider({ paused = false, children }) {
  const { user, refreshToken } = useUser() || {};
  const { contracts, handleCreateTask } = useTasks();
  const userId = user?.external_id;
  const hasActiveTask = (contracts?.length ?? 0) > 0;

  const [sessions, setSessions] = useState([]);
  const [autoStartEnabled, setAutoStartEnabled] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [phoneNowMs, setPhoneNowMs] = useState(Date.now());
  const [appIsActive, setAppIsActive] = useState(AppState.currentState === "active");
  const [skippedIds, setSkippedIds] = useState([]);
  const [startingId, setStartingId] = useState(null);
  const [rerollingId, setRerollingId] = useState(null);

  // Refs, not state: they must change instantly and must not trigger a render.
  const startingRef = useRef(false);
  const attemptedIds = useRef(new Set());

  // "Now" on the server's clock, however far off the phone's own is.
  const nowMs = phoneNowMs + serverOffsetMs;

  const refresh = useCallback(async () => {
    const requestSentAtMs = Date.now();
    try {
      // This runs on a 30-second interval for as long as the app is open, far
      // longer than a Clerk session token's own short lifetime — without a
      // fresh token first, every tick after the first one starts failing on
      // an expired JWT and silently never recovers, since the catch below
      // doesn't retry. rerollSession already does this; this poll just missed it.
      await refreshToken();
      const response = await fetchUpcomingFocusSessions();
      const responseReceivedAtMs = Date.now();
      setSessions(response.data?.sessions ?? []);
      setAutoStartEnabled(response.data?.autoStartEnabled === true);
      setServerOffsetMs(clockOffsetMs({
        serverNow: response.data?.serverNow, requestSentAtMs, responseReceivedAtMs,
      }));
      setPhoneNowMs(responseReceivedAtMs);
    } catch {
      // Keep showing what is already there; the next check tries again.
    }
  }, [refreshToken]);

  // Whether any not-yet-started session is close enough to start or to be over.
  const hasSoon = sessions.some((session) => {
    if (session.status !== "ACCEPTED" || session.selfTaskId) return false;
    const start = startTimeMs(session);
    return nowMs >= start - NEAR_MINUTES * MINUTE_MS
      && nowMs <= start + (session.graceMinutes + 1) * MINUTE_MS;
  });

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppIsActive(state === "active");
      if (state === "active") setPhoneNowMs(Date.now());
    });
    return () => subscription.remove();
  }, []);

  // Runs once when the app comes to the front (and when the speed changes), then on
  // a timer. Nothing runs while the app is in the background.
  useEffect(() => {
    if (!userId || !appIsActive) return undefined;
    refresh();
    const id = setInterval(refresh, hasSoon ? FAST_POLL_MS : SLOW_POLL_MS);
    return () => clearInterval(id);
  }, [userId, appIsActive, hasSoon, refresh]);

  // Reacts to the push arriving, not just being tapped — this fires whether the app
  // is foregrounded or backgrounded-but-running, unlike a tap-response listener.
  useEffect(() => {
    if (!userId) return undefined;
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      const type = notification.request.content.data?.type;
      if (typeof type === "string" && REFRESH_ON_NOTIFICATION_TYPES.has(type)) refresh();
    });
    return () => subscription.remove();
  }, [userId, refresh]);

  // The countdown clock only ticks while a start is close, so a person with nothing
  // scheduled costs no timers at all.
  useEffect(() => {
    if (!hasSoon || !appIsActive) return undefined;
    const id = setInterval(() => setPhoneNowMs(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [hasSoon, appIsActive]);

  const dashboardSession = useMemo(() => pickDashboardSession(sessions, nowMs), [sessions, nowMs]);
  // Set while a scheduled session is about to begin: the mission form can't start
  // a different one then (the server refuses it too).
  const startLock = useMemo(() => findStartLock(sessions, nowMs), [sessions, nowMs]);

  // Starts the real session, already linked to the scheduled one. The server decides
  // its title and skill; this phone only says which scheduled session and how long.
  // One start at a time, and each session is only ever attempted once here: a failure
  // is shown once and left to the Begin button, never retried in a loop.
  const startSession = useCallback(async (session) => {
    if (startingRef.current) return;
    startingRef.current = true;
    attemptedIds.current.add(session.id);
    setStartingId(session.id);
    try {
      await handleCreateTask({ durationMinutes: session.durationMinutes, focusSessionId: session.id });
    } catch (error) {
      Alert.alert("Couldn't start the session", describeFailure(error));
    } finally {
      startingRef.current = false;
      setStartingId(null);
      refresh();
    }
  }, [handleCreateTask, refresh]);

  // The automatic start: the same start as the Begin button, only when the rules in
  // utils/scheduledSession.js say it is safe (and only once per session).
  useEffect(() => {
    const due = shouldAutoStart({
      session: dashboardSession,
      nowMs,
      autoStartEnabled,
      appIsActive,
      hasActiveTask,
      paused,
      skippedIds,
      attemptedIds: attemptedIds.current,
    });
    if (due) startSession(dashboardSession);
  }, [dashboardSession, nowMs, autoStartEnabled, appIsActive, hasActiveTask, paused, skippedIds, startSession]);

  const rerollSession = useCallback(async (session) => {
    setRerollingId(session.id);
    try {
      await refreshToken();
      await rerollFocusSession(session.id);
    } catch (error) {
      Alert.alert("Couldn't re-roll", describeFailure(error));
    } finally {
      setRerollingId(null);
      refresh();
    }
  }, [refresh, refreshToken]);

  // "Not now": keeps this session from starting by itself on this phone. The Begin
  // button still works.
  const skipAutoStart = useCallback((sessionId) => {
    setSkippedIds((previous) => [...previous, sessionId]);
  }, []);

  const value = useMemo(() => ({
    sessions, nowMs, autoStartEnabled, dashboardSession, startLock, hasActiveTask, skippedIds,
    startingId, rerollingId, refresh, startSession, rerollSession, skipAutoStart,
  }), [
    sessions, nowMs, autoStartEnabled, dashboardSession, startLock, hasActiveTask, skippedIds,
    startingId, rerollingId, refresh, startSession, rerollSession, skipAutoStart,
  ]);

  return <ScheduledSessionContext.Provider value={value}>{children}</ScheduledSessionContext.Provider>;
}

export function useScheduledSessions() {
  return useContext(ScheduledSessionContext);
}
