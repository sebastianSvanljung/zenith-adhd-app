import axios from "axios";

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

let _token = null;

export const setAuthToken = (token) => {
  _token = token;
  if (token) {
    api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common["Authorization"];
  }
};

// ── User ──────────────────────────────────────────────────────────────────────
export const fetchUser    = (clerkId) => api.get(`/user/${clerkId}`);
export const createUser   = (data)    => api.post("/user", data);
export const deleteAccount = ()       => api.delete("/user/account");
export const markOnboardingComplete = () => api.post("/api/onboarding/complete");

// ── Tasks ─────────────────────────────────────────────────────────────────────
export const fetchTasks    = (clerkId) => api.get(`/api/tasks?externalId=${clerkId}`);
export const createTask    = (data)    => api.post("/api/tasks", data);
export const completeTask  = (taskId)  => api.post(`/api/tasks/${taskId}/complete`, {});
export const failTask      = (taskId)  => api.post(`/api/tasks/${taskId}/fail`, {});
export const pauseTask     = (taskId)  => api.post(`/api/tasks/${taskId}/pause`, {});
export const resumeTask    = (taskId)  => api.post(`/api/tasks/${taskId}/resume`, {});
export const setSessionReflection = (taskId, data) => api.patch(`/api/tasks/${taskId}/reflection`, data);

// ── Task templates (PRO+) ────────────────────────────────────────────────────
export const fetchTaskTemplates  = ()       => api.get("/api/task-templates");
export const createTaskTemplate  = (data)   => api.post("/api/task-templates", data);
export const deleteTaskTemplate  = (id)     => api.delete(`/api/task-templates/${id}`);

// ── Daily ─────────────────────────────────────────────────────────────────────
export const claimDailyChallenge = () => api.post("/api/daily-challenge/claim");

// ── Shop ──────────────────────────────────────────────────────────────────────
export const fetchShopState     = ()          => api.get("/api/shop/catalog");
export const purchaseCosmetic   = (id)        => api.post("/api/shop/cosmetic-purchase", { cosmeticId: id });
export const purchaseConsumable = (id)        => api.post("/api/shop/consumable-purchase", { consumableId: id });

// ── Stats ─────────────────────────────────────────────────────────────────────
export const fetchSummitHistory = (limit) => api.get(`/api/stats/summit-history?limit=${limit ?? 20}`);
// "text" rather than "blob" — React Native's own Blob implementation has no
// .text() method, so reading a blob response back out as a string doesn't work.
export const exportSessionsCsv  = ()      => api.get("/api/stats/export-csv", { responseType: "text" });
export const fetchInsights      = ()      => api.get("/api/stats/insights");

// ── Presence ──────────────────────────────────────────────────────────────────
export const fetchFriendsPresence = () => api.get("/api/presence/friends");

// ── Focus Together scheduling ───────────────────────────────────────────────
export const scheduleFocusSession       = (data) => api.post("/api/focus-together/sessions", data);
export const fetchUpcomingFocusSessions = ()     => api.get("/api/focus-together/sessions");
export const acceptFocusSession         = (id)   => api.post(`/api/focus-together/sessions/${id}/accept`);
export const declineFocusSession        = (id)   => api.post(`/api/focus-together/sessions/${id}/decline`);
export const cancelFocusSession         = (id)   => api.delete(`/api/focus-together/sessions/${id}`);
export const rerollFocusSession         = (id)   => api.post(`/api/focus-together/sessions/${id}/reroll`);

// ── Skills ────────────────────────────────────────────────────────────────────
export const prestigeSkill = (skillName) => api.post("/skills/prestige", { skillName });

// ── Achievements ──────────────────────────────────────────────────────────────
export const fetchAchievements = () => api.get("/achievements");

// ── Stripe ────────────────────────────────────────────────────────────────────
export const createCheckoutSession = (targetTier) =>
  api.post("/payments/create-session", { targetTier });

export const createPortalSession = () => api.post("/payments/create-portal-session");
export const syncSubscription    = () => api.post("/subscription/sync");

export const setUsername           = (username) => api.patch("/api/username", { username });
export const searchUsers           = (query)     => api.get(`/api/users/search?q=${encodeURIComponent(query)}`);
export const sendFriendRequest     = (userId)    => api.post("/api/friends/request", { userId });
export const acceptFriendRequest   = (id)        => api.post(`/api/friends/${id}/accept`);
export const declineFriendRequest  = (id)        => api.post(`/api/friends/${id}/decline`);
export const removeFriend          = (id)        => api.delete(`/api/friends/${id}`);
export const fetchFriends          = ()          => api.get("/api/friends");
export const fetchWeeklyLeaderboard = ()         => api.get("/api/leaderboard/weekly");
export const fetchInviteCode        = ()         => api.get("/api/friends/invite-code");
export const redeemInviteCode       = (code)     => api.post("/api/friends/redeem-invite", { code });
export const acknowledgeLeaderboardWin = ()      => api.post("/api/leaderboard/acknowledge-win");

// ── Error reporting ───────────────────────────────────────────────────────────
// Fire-and-forget by design — a failure reporting a crash must never itself
// throw, or a network hiccup during an actual crash turns one problem into two.
export const reportClientError = (payload) => api.post("/api/client-error", payload).catch(() => {});

export default api;
