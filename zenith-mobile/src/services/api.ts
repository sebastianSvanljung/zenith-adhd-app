import axios from "axios";
import type { Id } from "../types";

const BASE = process.env.EXPO_PUBLIC_API_BASE || "http://localhost:5000";

// axios defaults to timeout: 0 (never times out). A request that stalls —
// a dropped connection during a network transition, a brief backend hiccup —
// then hangs forever: the promise never resolves or rejects, so the
// try/catch/finally blocks every screen already has never get a chance to
// run, and setLoading(false) never fires. The screen shows a spinner
// permanently, with no retry path, since the hung request itself is the only
// thing keeping it stuck — only killing the JS process (an app restart)
// clears it. A timeout guarantees every request eventually settles one way
// or another, so the error states screens already have can actually engage.
const api = axios.create({ baseURL: BASE, timeout: 15000 });

let _token: string | null = null;

export const setAuthToken = (token: string | null): void => {
  _token = token;
  if (token) {
    api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common["Authorization"];
  }
};

// ── What the server is sent ───────────────────────────────────────────────────
// Only the requests are typed here. What the server answers is still whatever
// axios assumes, until each answer is written down next to the backend route.
export type CreateTaskPayload = {
  taskName: string;
  durationMinutes: number;
  skillName?: string | null;
  focusSessionId?: Id | null;
};

export type TaskTemplatePayload = {
  taskName: string;
  durationMinutes: number;
  skillName: string;
};

export type ReflectionPayload = {
  rating?: number;
  note?: string;
};

export type ScheduleFocusSessionPayload = {
  friendUserId: Id;
  scheduledAt: string;
  durationMinutes: number;
};

export type ClientErrorPayload = {
  message: string;
  stack?: string;
  platform: string;
  screen: string;
  appVersion?: string;
};

// ── User ──────────────────────────────────────────────────────────────────────
export const fetchUser    = (clerkId: string) => api.get(`/user/${clerkId}`);
export const createUser   = ()                => api.post("/user");
export const deleteAccount = ()               => api.delete("/user/account");
export const markOnboardingComplete = () => api.post("/api/onboarding/complete");

// ── Tasks ─────────────────────────────────────────────────────────────────────
export const fetchTasks    = (clerkId: string)  => api.get(`/api/tasks?externalId=${clerkId}`);
export const createTask    = (data: CreateTaskPayload) => api.post("/api/tasks", data);
export const completeTask  = (taskId: Id)  => api.post(`/api/tasks/${taskId}/complete`, {});
export const failTask      = (taskId: Id)  => api.post(`/api/tasks/${taskId}/fail`, {});
export const pauseTask     = (taskId: Id)  => api.post(`/api/tasks/${taskId}/pause`, {});
export const resumeTask    = (taskId: Id)  => api.post(`/api/tasks/${taskId}/resume`, {});
export const setSessionReflection = (taskId: Id, data: ReflectionPayload) => api.patch(`/api/tasks/${taskId}/reflection`, data);

// ── Task templates (PRO+) ────────────────────────────────────────────────────
export const fetchTaskTemplates  = ()       => api.get("/api/task-templates");
export const createTaskTemplate  = (data: TaskTemplatePayload) => api.post("/api/task-templates", data);
export const deleteTaskTemplate  = (id: Id) => api.delete(`/api/task-templates/${id}`);

// ── Daily ─────────────────────────────────────────────────────────────────────
export const claimDailyChallenge = () => api.post("/api/daily-challenge/claim");

// ── Shop ──────────────────────────────────────────────────────────────────────
export const fetchShopState     = ()          => api.get("/api/shop/catalog");
export const purchaseCosmetic   = (id: Id)    => api.post("/api/shop/cosmetic-purchase", { cosmeticId: id });
export const purchaseConsumable = (id: Id)    => api.post("/api/shop/consumable-purchase", { consumableId: id });

// ── Stats ─────────────────────────────────────────────────────────────────────
export const fetchSummitHistory = (limit?: number) => api.get(`/api/stats/summit-history?limit=${limit ?? 20}`);
// "text" rather than "blob" — React Native's own Blob implementation has no
// .text() method, so reading a blob response back out as a string doesn't work.
export const exportSessionsCsv  = ()      => api.get("/api/stats/export-csv", { responseType: "text" });
export const fetchInsights      = ()      => api.get("/api/stats/insights");
export const fetchWeeklyRecap   = ()      => api.get("/api/stats/weekly-recap");

// ── Presence ──────────────────────────────────────────────────────────────────
export const fetchFriendsPresence = () => api.get("/api/presence/friends");

// ── Focus Together scheduling ───────────────────────────────────────────────
export const scheduleFocusSession       = (data: ScheduleFocusSessionPayload) => api.post("/api/focus-together/sessions", data);
export const fetchUpcomingFocusSessions = ()       => api.get("/api/focus-together/sessions");
export const acceptFocusSession         = (id: Id) => api.post(`/api/focus-together/sessions/${id}/accept`);
export const declineFocusSession        = (id: Id) => api.post(`/api/focus-together/sessions/${id}/decline`);
export const cancelFocusSession         = (id: Id) => api.delete(`/api/focus-together/sessions/${id}`);
export const rerollFocusSession         = (id: Id) => api.post(`/api/focus-together/sessions/${id}/reroll`);

// ── Skills ────────────────────────────────────────────────────────────────────
export const prestigeSkill = (skillName: string) => api.post("/skills/prestige", { skillName });

// ── Achievements ──────────────────────────────────────────────────────────────
export const fetchAchievements = () => api.get("/achievements");

export const syncSubscription = () => api.post("/subscription/sync");

export const setUsername           = (username: string) => api.patch("/api/username", { username });
export const searchUsers           = (query: string)    => api.get(`/api/users/search?q=${encodeURIComponent(query)}`);
export const sendFriendRequest     = (userId: Id)       => api.post("/api/friends/request", { userId });
export const acceptFriendRequest   = (id: Id)           => api.post(`/api/friends/${id}/accept`);
export const declineFriendRequest  = (id: Id)           => api.post(`/api/friends/${id}/decline`);
export const removeFriend          = (id: Id)           => api.delete(`/api/friends/${id}`);
export const fetchFriends          = ()                 => api.get("/api/friends");
export const fetchWeeklyLeaderboard = ()                => api.get("/api/leaderboard/weekly");
export const fetchInviteCode        = ()                => api.get("/api/friends/invite-code");
export const redeemInviteCode       = (code: string)    => api.post("/api/friends/redeem-invite", { code });
export const acknowledgeLeaderboardWin = ()             => api.post("/api/leaderboard/acknowledge-win");

// ── Error reporting ───────────────────────────────────────────────────────────
// Fire-and-forget by design — a failure reporting a crash must never itself
// throw, or a network hiccup during an actual crash turns one problem into two.
export const reportClientError = (payload: ClientErrorPayload) => api.post("/api/client-error", payload).catch(() => {});

export default api;
