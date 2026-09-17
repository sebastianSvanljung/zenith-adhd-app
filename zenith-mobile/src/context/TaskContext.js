import React, { createContext, useState, useEffect, useContext, useCallback } from "react";
import { useUser } from "./UserContext";
import { fetchTasks, createTask, completeTask, failTask, pauseTask, resumeTask } from "../services/api";
import { beginSessionActivity, endSessionActivity } from "../services/liveActivity";
import { scheduleSessionCompleteNotification, cancelSessionCompleteNotification } from "../services/notifications";
import { CREDITS_ICON } from "../constants/currency";

const TaskContext = createContext(null);

export function TaskProvider({ children }) {
  const { user, fetchUser, refreshToken, userId, markAchievementsUnseen } = useUser();
  const [contracts,     setContracts]     = useState([]);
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
      return freshContracts;
    } catch (err) {
      console.error("[TaskContext] loadContracts failed:", err.message);
      return null;
    }
  }, [refreshToken, user?.external_id, userId]);

  useEffect(() => {
    if (user) loadContracts();
    else setContracts([]);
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
      beginSessionActivity({ title: taskName, skillName, durationMinutes });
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
      // A Live Activity can't freeze wall-clock time to show a "Paused" state —
      // ending it here and starting a fresh one on resume (below) is what
      // actually stops it from counting down toward a stale deadline and
      // falsely showing "Session Completed!" while the session is just on
      // hold. Only the featured (first) contract ever has one, same
      // convention beginSessionActivity/endSessionActivity already follow.
      const featured = contracts[0];
      if (featured && String(featured.id) === String(taskId)) {
        endSessionActivity();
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
        const durationMinutes = (Date.parse(res.data.deadline) - Date.now()) / 60000;
        beginSessionActivity({ title: featured.title, skillName: featured.skill_name, durationMinutes });
      }
    } catch {
      addNotification({ type: "error", message: "Could not resume session" });
    }
  }, [refreshToken, addNotification, contracts]);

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
