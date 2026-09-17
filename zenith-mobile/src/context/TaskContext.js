import React, { createContext, useState, useEffect, useContext, useCallback } from "react";
import { AppState } from "react-native";
import { useUser } from "./UserContext";
import { fetchTasks, createTask, completeTask, failTask, pauseTask, resumeTask } from "../services/api";
import {
  beginSessionActivity, endSessionActivity,
  pauseSessionActivity, resumeSessionActivity,
  getPendingWidgetAction, clearPendingWidgetAction,
} from "../services/liveActivity";
import { scheduleSessionCompleteNotification, cancelSessionCompleteNotification } from "../services/notifications";
import { CREDITS_ICON } from "../constants/currency";

const TaskContext = createContext(null);

export function TaskProvider({ children }) {
  const { user, fetchUser, refreshToken, userId, markAchievementsUnseen } = useUser();
  const [contracts,     setContracts]     = useState([]);
  const [contractsLoaded, setContractsLoaded] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loot,          setLoot]          = useState(null);
  const [levelUpData,   setLevelUpData]   = useState(null);
  const [prestigeData,  setPrestigeData]  = useState(null);
  const pendingMilestone = React.useRef(null);

  // Returns the freshly fetched list so callers can react to it immediately —
  // reading the `contracts` state right after this resolves would still see the
  // pre-fetch value, since setContracts() doesn't apply synchronously. Returns
  // null on failure so callers can tell "confirmed empty" apart from "unknown".
  const loadContracts = useCallback(async () => {
    if (!user?.external_id && !userId) return [];
    try {
      await refreshToken();
      const res = await fetchTasks(user?.external_id || userId);
      const freshContracts = res.data || [];
      setContracts(freshContracts);
      setContractsLoaded(true);
      return freshContracts;
    } catch (err) {
      console.error("[TaskContext] loadContracts failed:", err.message);
      return null;
    }
  }, [refreshToken, user?.external_id, userId]);

  useEffect(() => {
    if (user) {
      loadContracts();
    } else {
      setContracts([]);
      setContractsLoaded(false);
    }
  }, [user?.id]);

  // Optimistic, local-only removal for a contract already confirmed complete —
  // used to close the session-complete screen instantly instead of waiting on
  // another network round trip that could stall or silently fail.
  const removeContract = useCallback((taskId) => {
    setContracts(prev => prev.filter(c => String(c.id) !== String(taskId)));
  }, []);

  const addNotification = useCallback((notif) => {
    const id = Date.now();
    setNotifications(prev => [...prev, { ...notif, id }]);
    setTimeout(() => setNotifications(prev => prev.filter(n => n.id !== id)), 4000);
  }, []);

  const handleCreateTask = useCallback(async ({ taskName, durationMinutes, skillName }) => {
    await refreshToken();
    const hadNoActiveSession = contracts.length === 0;
    const res = await createTask({ taskName, durationMinutes, skillName });
    await loadContracts();
    if (hadNoActiveSession) {
      beginSessionActivity({ taskId: res.data.id, title: taskName, skillName, durationMinutes });
    }
    if (res.data?.deadline) {
      scheduleSessionCompleteNotification(res.data.id, res.data.deadline);
    }
    return res.data;
  }, [refreshToken, loadContracts, contracts]);

  const handleComplete = useCallback(async (taskId) => {
    try {
      await refreshToken();
      const oldStreak = user?.streak ?? 0;
      const res = await completeTask(String(taskId));
      cancelSessionCompleteNotification(taskId);
      // Delay contract refresh so DoneOverlay has time to show the reward animation
      // before the modal closes due to the active contract disappearing.
      // Caught rather than left to reject silently — this is the only thing that
      // closes the session-complete modal, so a network hiccup here must never
      // leave someone stuck looking at it with no way out (DoneOverlay's own
      // "Continue" button covers the same case on demand, but this must not fail
      // silently even if nobody notices they need to tap it).
      setTimeout(async () => {
        try {
          const [freshContracts] = await Promise.all([loadContracts(), fetchUser()]);
          if (freshContracts && freshContracts.length === 0) endSessionActivity();
        } catch (refreshError) {
          console.error("[TaskContext] post-completion refresh failed:", refreshError.message);
        }
      }, 4000);

      const {
        reward, leveledUp, newLevel, skillLeveledUp, skillHit99, newSkillLevel,
        milestone, streak_bonus, skill_milestone_credits, overlap_minutes,
      } = res.data;
      const newStreak = res.data.user?.streak ?? 0;

      // Loot isn't shown here — completion has two different callers (the
      // full-screen SessionScreen and the Dashboard's inline ContractCard),
      // each with its own reveal animation already in progress at this exact
      // moment, and popping a global Modal on top of either right now would
      // cut that animation off before it's visible. Each caller reads
      // result.drop from what this function returns and shows loot once its
      // own reveal has actually finished.

      // Build milestone payload for the modal (used below to sequence it correctly)
      const milestonePayload = milestone ? {
        type:            "milestone",
        days:            milestone.days,
        credits_earned:  milestone.credits_earned,
        loot:            milestone.loot,
        shield_unlocked: milestone.shield_unlocked,
      } : null;

      // Trigger the right celebration based on what happened.
      // Milestone is always sequenced after any level-up to avoid two modals stacking.
      const hasLevelCelebration = skillHit99 || leveledUp || skillLeveledUp;

      if (skillHit99) {
        setLevelUpData({
          type:      "skill99",
          skillName: res.data.skill_name || null,
          level:     99,
          xpGain:    reward,
          tier:      user?.account_tier ?? 0,
        });
      } else if (leveledUp) {
        setLevelUpData({
          type:      "totalLevelUp",
          level:     newLevel,
          xpGain:    reward,
          skillName: res.data.skill_name || null,
          tier:      user?.account_tier ?? 0,
        });
      } else if (skillLeveledUp) {
        setLevelUpData({
          type:      "skillLevelUp",
          skillName: res.data.skill_name || null,
          level:     newSkillLevel,
          xpGain:    reward,
          tier:      user?.account_tier ?? 0,
          skillMilestoneCredits: skill_milestone_credits || 0,
        });
      } else if (reward) {
        addNotification({ type: "success", message: `+${reward} XP earned` });
      }

      if (milestonePayload) {
        if (hasLevelCelebration) {
          // Queue the milestone to fire after the level-up modal auto-dismisses.
          // The slowest auto-dismiss is skill99 at 5000ms; add 1s buffer.
          pendingMilestone.current = milestonePayload;
          setTimeout(() => {
            if (pendingMilestone.current) {
              setLevelUpData(pendingMilestone.current);
              pendingMilestone.current = null;
            }
          }, 6000);
        } else {
          setLevelUpData(milestonePayload);
        }
      }

      // Streak increment notification (only if no full milestone modal is showing)
      if (newStreak > oldStreak && !milestonePayload) {
        addNotification({ type: "success", message: `${newStreak}-day streak` + (streak_bonus ? `  ${CREDITS_ICON} +${streak_bonus} Credits` : "") });
      }

      if ((res.data.achievements_unlocked ?? []).length > 0) markAchievementsUnseen();

      // Reward was reduced or zeroed because this task's window overlapped
      // another completed one — surfaced so a genuine overlap doesn't look
      // like a shortfall with no explanation.
      if (overlap_minutes > 0) {
        addNotification({ type: "info", message: "Partial credit — overlapped another session" });
      }

      return res.data;
    } catch (err) {
      addNotification({ type: "error", message: "Could not collect reward" });
      // Re-thrown so the caller (SessionScreen's handleCollect) knows the
      // completion genuinely failed and doesn't fall back to a fake reward
      // preview, then show the full celebration screen for a session the
      // server never actually marked complete.
      throw err;
    }
  }, [refreshToken, loadContracts, fetchUser, addNotification, markAchievementsUnseen, user?.streak, user?.account_tier]);

  const handleAbort = useCallback(async (taskId) => {
    try {
      await refreshToken();
      const oldStreak = user?.streak ?? 0;
      const res = await failTask(String(taskId));
      cancelSessionCompleteNotification(taskId);
      const [freshContracts] = await Promise.all([loadContracts(), fetchUser()]);
      if (freshContracts && freshContracts.length === 0) endSessionActivity();

      // Warn if the streak was wiped (not a grace-period drop)
      if (!res.data.grace_period && oldStreak > 0 && !res.data.streak_shield_used) {
        addNotification({ type: "error", message: `Streak lost — was ${oldStreak} days` });
      }
    } catch {
      addNotification({ type: "error", message: "Could not drop task" });
    }
  }, [refreshToken, loadContracts, fetchUser, addNotification, user?.streak]);

  const handlePause = useCallback(async (taskId) => {
    try {
      await refreshToken();
      const res = await pauseTask(String(taskId));
      cancelSessionCompleteNotification(taskId);
      setContracts(prev => prev.map(contract => (
        String(contract.id) === String(taskId)
          ? { ...contract, paused_at: res.data.paused_at }
          : contract
      )));
      // Only the featured (first) contract ever has a Live Activity — same
      // convention beginSessionActivity/endSessionActivity already follow.
      const featured = contracts[0];
      if (featured && String(featured.id) === String(taskId) && featured.deadline) {
        const remainingSeconds = (Date.parse(featured.deadline) - Date.parse(res.data.paused_at)) / 1000;
        pauseSessionActivity(remainingSeconds);
      }
    } catch {
      addNotification({ type: "error", message: "Could not pause session" });
    }
  }, [refreshToken, addNotification, contracts]);

  const handleResume = useCallback(async (taskId) => {
    try {
      await refreshToken();
      const res = await resumeTask(String(taskId));
      if (res.data?.deadline) {
        scheduleSessionCompleteNotification(taskId, res.data.deadline);
      }
      setContracts(prev => prev.map(contract => (
        String(contract.id) === String(taskId)
          ? {
              ...contract,
              paused_at:          null,
              deadline:           res.data.deadline,
              pause_seconds_used: res.data.pause_seconds_used,
            }
          : contract
      )));
      const featured = contracts[0];
      if (featured && String(featured.id) === String(taskId) && res.data?.deadline) {
        const durationSeconds = (Date.parse(res.data.deadline) - Date.now()) / 1000;
        resumeSessionActivity(durationSeconds);
      }
    } catch {
      addNotification({ type: "error", message: "Could not resume session" });
    }
  }, [refreshToken, addNotification, contracts]);

  // Reconciles a pause/resume tap made from the Live Activity's own button.
  // That button can't call the real API (the widget extension has no auth
  // token), so it just flips the widget's own display and leaves a pending
  // action here — this applies the real pause/resume next time the app is in
  // the foreground, then corrects the widget if the server didn't agree (e.g.
  // the pause allowance was already used up).
  const reconcilePendingWidgetAction = useCallback(async () => {
    const pending = getPendingWidgetAction();
    if (!pending?.action || !pending.taskId) return;

    // Contracts may not have loaded yet on a cold app launch (widget button
    // tapped while the app was fully closed, then opened fresh) — wait rather
    // than mistaking "not loaded yet" for "session no longer exists" and
    // discarding a pending action that's still perfectly valid.
    if (!contractsLoaded) return;

    const contract = contracts.find(c => String(c.id) === String(pending.taskId));
    if (!contract) {
      clearPendingWidgetAction();
      return;
    }

    try {
      await refreshToken();
      if (pending.action === "pause") {
        const res = await pauseTask(String(pending.taskId));
        cancelSessionCompleteNotification(pending.taskId);
        setContracts(prev => prev.map(c => (
          String(c.id) === String(pending.taskId) ? { ...c, paused_at: res.data.paused_at } : c
        )));
        // Corrects the widget's tap-time estimate to the server's real timestamp.
        const remainingSeconds = (Date.parse(contract.deadline) - Date.parse(res.data.paused_at)) / 1000;
        pauseSessionActivity(remainingSeconds);
      } else if (pending.action === "resume") {
        const res = await resumeTask(String(pending.taskId));
        if (res.data?.deadline) scheduleSessionCompleteNotification(pending.taskId, res.data.deadline);
        setContracts(prev => prev.map(c => (
          String(c.id) === String(pending.taskId)
            ? { ...c, paused_at: null, deadline: res.data.deadline, pause_seconds_used: res.data.pause_seconds_used }
            : c
        )));
        const durationSeconds = (Date.parse(res.data.deadline) - Date.now()) / 1000;
        resumeSessionActivity(durationSeconds);
      }
    } catch {
      // The widget already toggled itself on tap; the real state never changed
      // server-side, so put the widget back in sync with the truth instead of
      // leaving it showing something the server never agreed to.
      if (pending.action === "pause") {
        const durationSeconds = (Date.parse(contract.deadline) - Date.now()) / 1000;
        resumeSessionActivity(durationSeconds);
      } else if (contract.paused_at) {
        const remainingSeconds = (Date.parse(contract.deadline) - Date.parse(contract.paused_at)) / 1000;
        pauseSessionActivity(remainingSeconds);
      }
      addNotification({
        type: "error",
        message: pending.action === "pause" ? "Could not pause session" : "Could not resume session",
      });
    } finally {
      clearPendingWidgetAction();
    }
  }, [contracts, contractsLoaded, refreshToken, addNotification]);

  useEffect(() => {
    reconcilePendingWidgetAction();
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") reconcilePendingWidgetAction();
    });
    return () => sub.remove();
  }, [reconcilePendingWidgetAction]);

  const dismissLevelUp = useCallback(() => {
    // If the user manually taps to dismiss before the auto-dismiss fires, cancel
    // any pending milestone so it doesn't appear several seconds later unexpectedly.
    pendingMilestone.current = null;
    setLevelUpData(null);
  }, []);

  return (
    <TaskContext.Provider value={{
      contracts, loadContracts, removeContract,
      notifications, addNotification,
      loot, setLoot,
      levelUpData, setLevelUpData, dismissLevelUp,
      prestigeData, setPrestigeData,
      handleCreateTask, handleComplete, handleAbort, handlePause, handleResume,
    }}>
      {children}
    </TaskContext.Provider>
  );
}

export const useTasks = () => useContext(TaskContext);
