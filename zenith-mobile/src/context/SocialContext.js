import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useUser } from "./UserContext";
import { useScheduledSessions } from "./ScheduledSessionContext";
import { fetchFriends, fetchWeeklyLeaderboard } from "../services/api";
import { describeSocialCard, standingFrom } from "../utils/socialCard";

// Kept on this phone, not per account: it only means "stop suggesting I add a friend".
const DISMISSED_KEY = "zenith_social_invite_dismissed";

// Coming back to the Dashboard or the app shouldn't hit the server every time.
const MIN_REFRESH_GAP_MS = 20000;

const NOT_LOADED = { loaded: false, friendCount: 0, incomingRequests: 0, rank: null, total: 0, activeDays: null };

const SocialContext = createContext(null);

// One place that knows how much is going on socially — friends, requests waiting,
// where you stand this week — so the Dashboard card and the dot on the More tab always
// agree and share a single fetch. Invites to a scheduled session come from the
// ScheduledSessionContext, which already keeps them fresh.
export function SocialProvider({ children }) {
  const { userId, refreshToken } = useUser() || {};
  const { sessions = [] } = useScheduledSessions() || {};

  const [summary, setSummary]     = useState(NOT_LOADED);
  const [dismissed, setDismissed] = useState(false);
  const lastRefreshAt = useRef(0);

  useEffect(() => {
    AsyncStorage.getItem(DISMISSED_KEY)
      .then(value => setDismissed(value === "1"))
      .catch(() => {});
  }, []);

  const refresh = useCallback(async ({ force = false } = {}) => {
    if (!userId) return;

    const now = Date.now();
    if (!force && now - lastRefreshAt.current < MIN_REFRESH_GAP_MS) return;
    lastRefreshAt.current = now;

    try {
      await refreshToken();
      const friendsResponse = await fetchFriends();
      const friends  = friendsResponse.data?.friends ?? [];
      const incoming = friendsResponse.data?.incoming_requests ?? [];

      // The standing only matters once there are friends to stand among.
      let standing = null;
      if (friends.length > 0) {
        try {
          const leaderboardResponse = await fetchWeeklyLeaderboard();
          const rows = Array.isArray(leaderboardResponse.data) ? leaderboardResponse.data : [];
          standing = standingFrom(rows);
        } catch {
          // The card falls back to a neutral line without it.
        }
      }

      setSummary({
        loaded:           true,
        friendCount:      friends.length,
        incomingRequests: incoming.length,
        rank:             standing?.rank ?? null,
        total:            standing?.total ?? 0,
        activeDays:       standing?.activeDays ?? null,
      });
    } catch {
      // Best-effort: with no answer the card just stays hidden. Allow a retry soon.
      lastRefreshAt.current = 0;
    }
  }, [userId, refreshToken]);

  // A different account means different friends.
  useEffect(() => { setSummary(NOT_LOADED); }, [userId]);
  useEffect(() => { refresh({ force: true }); }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const dismissInvite = useCallback(() => {
    setDismissed(true);
    AsyncStorage.setItem(DISMISSED_KEY, "1").catch(() => {});
  }, []);

  const pendingInvites = sessions.filter(session => session.status === "PENDING" && !session.isCreator).length;

  const value = useMemo(() => ({
    card:       describeSocialCard({ summary: { ...summary, pendingInvites }, dismissed }),
    hasWaiting: summary.incomingRequests + pendingInvites > 0,
    refresh,
    dismissInvite,
  }), [summary, pendingInvites, dismissed, refresh, dismissInvite]);

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
}

export function useSocial() {
  return useContext(SocialContext);
}
