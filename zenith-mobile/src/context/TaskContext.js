import React, { createContext, useState, useEffect, useContext, useCallback } from "react";
import { useUser } from "./UserContext";
import { fetchTasks, createTask, completeTask, failTask, pauseTask, resumeTask, setSessionReflection } from "../services/api";
import { beginSessionActivity, endSessionActivity } from "../services/liveActivity";
import { scheduleSessionCompleteNotification, cancelSessionCompleteNotification } from "../services/notifications";
import { recordSessionCompleted, maybeRequestReview } from "../utils/reviewPrompt";
import { planSessionCelebrations } from "../utils/sessionCelebrationPlan";
import { useCelebrationQueue } from "../hooks/useCelebrationQueue";
import { useDeepFocus } from "../hooks/useDeepFocus";
import { makeToast, withToast, streakLostToast } from "../utils/toasts";
import { TIER_MAX_PAUSE_SECONDS } from "../constants/pause";

// Rarities worth asking for a review over — matches the escalating-celebration
// tiers DropReveal already treats as a real moment (see its CELEBRATION_BY_RARITY).
const REVIEW_WORTHY_RARITIES = new Set(["epic", "legendary", "mythic"]);

const TaskContext = createContext(null);

// How long a reward screen can sit untouched before the contract is cleaned up anyway.
const FINISH_FALLBACK_MS = 60000;

// Finishing the reward screen closes the session modal; the level-up modal waits
// a moment so it isn't asked to open while that one is still sliding away, which
// iOS can silently refuse.
const MODAL_SETTLE_MS = 500;

// How long after the last celebration closes before the review prompt may appear.
const REVIEW_PROMPT_DELAY_MS = 800;

// One quiet second try for saving how a session went, after a short pause.
const REFLECTION_RETRY_MS = 3000;

// A routine toast ("Could not drop task") clears in 4 seconds. A streak loss
// is held onscreen longer — it is the single heaviest negative moment in the
// app, and 4 seconds would read as just as dismissive as any other error.

export function TaskProvider({ children }) {
  const { user, fetchUser, refreshToken, userId, markAchievementsUnseen } = useUser();
  const [contracts,     setContracts]     = useState([]);
  // False until the server has answered, so "no sessions" can be told apart from "not asked yet".
  const [contractsLoaded, setContractsLoaded] = useState(false);
  const deepFocus = useDeepFocus({
    contracts,
    contractsLoaded,
    maxPauseSeconds: TIER_MAX_PAUSE_SECONDS[user?.account_tier ?? 0] ?? 0,
  });
  const { turnOn: turnOnDeepFocus } = deepFocus;
  const [notifications, setNotifications] = useState([]);
  const [prestigeData,  setPrestigeData]  = useState(null);
  const {
    current: levelUpData, show: showCelebrations,
    dismiss: dismissLevelUp, afterCelebrations,
  } = useCelebrationQueue();
  // The skill whose Prestige confirmation sheet is open, or null.
  const [prestigeSkillName, setPrestigeSkillName] = useState(null);
  const openPrestige  = useCallback((skillName) => setPrestigeSkillName(skillName), []);
  const closePrestige = useCallback(() => setPrestigeSkillName(null), []);
  // True once the player chose "Prestige now", so the review prompt stays out of the way.
  const prestigeWanted = React.useRef(false);
  const prestigeFromCelebration = useCallback((skillName) => {
    prestigeWanted.current = true;
    afterCelebrations(() => openPrestige(skillName));
    dismissLevelUp();
  }, [afterCelebrations, openPrestige, dismissLevelUp]);
  // Celebrations held back until the player leaves the reward screen, by task id.
  const celebrationsRef = React.useRef({});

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
    if (user) loadContracts();
    else {
      setContracts([]);
      setContractsLoaded(false);
    }
  }, [user?.id]);

  // Optimistic, local-only removal for a contract already confirmed complete —
  // used to close the session-complete screen instantly instead of waiting on
  // another network round trip that could stall or silently fail.
  const removeContract = useCallback((taskId) => {
    setContracts(prev => prev.filter(contract => String(contract.id) !== String(taskId)));
  }, []);

  const dismissNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(notification => notification.id !== id));
  }, []);

  const addNotification = useCallback((notif) => {
    const toast = makeToast(notif);
    setNotifications(prev => withToast(prev, toast));
    setTimeout(() => dismissNotification(toast.id), toast.duration);
  }, [dismissNotification]);

  const handleCreateTask = useCallback(async ({ taskName, durationMinutes, skillName, focusSessionId, isDeepFocus }) => {
    await refreshToken();
    const hadNoActiveSession = contracts.length === 0;
    const res = await createTask({ taskName, durationMinutes, skillName, focusSessionId });
    await loadContracts();
    // After the list is loaded: Deep Focus ends itself for a session it cannot find in it.
    if (isDeepFocus && res.data?.id) turnOnDeepFocus(res.data.id);
    if (hadNoActiveSession) {
      // A scheduled Focus Together start is named and given its skill by the server,
      // so the widget shows what the server chose, not what this phone sent.
      beginSessionActivity({
        title:     res.data?.title ?? taskName,
        skillName: res.data?.skill_name ?? skillName,
        durationMinutes,
      });
    }
    if (res.data?.deadline) {
      scheduleSessionCompleteNotification(res.data.id, res.data.deadline);
    }
    return res.data;
  }, [refreshToken, loadContracts, contracts, turnOnDeepFocus]);

  // Runs once the player is done with the reward screen (Continue), or after a
  // fallback delay if they never tap it. Drops the finished contract, plays the
  // level-up / milestone celebrations that were held back so they don't cover
  // the reward reveal, and refreshes contracts and the user from the server.
  // Safe to call twice for the same task — the second call finds nothing to do
  // but the refresh, which is harmless.
  const finishCompletion = useCallback((taskId) => {
    removeContract(taskId);
    const celebrate = celebrationsRef.current[taskId];
    delete celebrationsRef.current[taskId];
    if (celebrate) setTimeout(celebrate, MODAL_SETTLE_MS);

    (async () => {
      try {
        const [freshContracts] = await Promise.all([loadContracts(), fetchUser()]);
        if (freshContracts && freshContracts.length === 0) endSessionActivity();
      } catch (refreshError) {
        console.error("[TaskContext] post-completion refresh failed:", refreshError.message);
      }
    })();
  }, [removeContract, loadContracts, fetchUser]);

  const handleComplete = useCallback(async (taskId) => {
    try {
      await refreshToken();
      const oldStreak = user?.streak ?? 0;
      const oldLevel  = user?.level ?? null;
      const res = await completeTask(String(taskId));
      cancelSessionCompleteNotification(taskId);

      const {
        reward, leveledUp, newLevel, skillHit99,
        milestone, overlap_minutes, drop, focus_milestones,
      } = res.data;
      // Where this session started, so a jump over a rank boundary (4 to 6) still
      // shows the new rank. Falls back to one level back when the old level is unknown.
      const levelBefore = Math.min(oldLevel ?? newLevel - 1, newLevel - 1);
      const newStreak = res.data.user?.streak ?? 0;

      // Counts every real completion, independent of the celebration machinery
      // below, so the review-prompt's own "not before session 2" rule always
      // sees an accurate count regardless of what else did or didn't fire.
      recordSessionCompleted();

      // The reward screen (RewardCeremony) plays the reveal itself — XP, skill bar,
      // extras, and any loot drop — and calls finishCompletion when the player
      // taps Continue. Everything below that would pop a modal or toast on top of
      // that reveal is held in celebrationsRef until then.
      if ((res.data.achievements_unlocked ?? []).length > 0) markAchievementsUnseen();

      const celebrate = () => {
        prestigeWanted.current = false;
        // Build milestone payload for the modal (used below to sequence it correctly)
        const milestonePayload = milestone ? {
          type:            "milestone",
          days:            milestone.days,
          credits_earned:  milestone.credits_earned,
          loot:            milestone.loot,
          shield_unlocked: milestone.shield_unlocked,
        } : null;

        // The sequencing decision (what shows, what's deferred, what's skipped
        // outright) lives in planSessionCelebrations — a pure function so it's
        // actually unit-tested. This block only acts on what it returns.
        const plan = planSessionCelebrations({
          skillHit99, leveledUp, milestone: milestonePayload,
          streakIncreased: newStreak > oldStreak,
          hasOverlap:      overlap_minutes > 0,
        });

        // Finishing a session never changes a skill's prestige count, so the copy already
        // held is right. Null means the skill isn't loaded, and the card then states no perks.
        const masteredSkill = user?.mastery?.find(skill => skill.skill_name === res.data.skill_name);

        const levelModal = plan.levelModal === "skill99"
          ? {
              type:                "skill99",
              skillName:           res.data.skill_name || null,
              previousLevel:       res.data.skill_progress?.level_before ?? 98,
              rankLevel:           leveledUp ? newLevel : null,
              prestigeLevelBefore: masteredSkill ? masteredSkill.prestige_level ?? 0 : null,
            }
          : plan.levelModal === "totalLevelUp"
            ? { type: "totalLevelUp", level: newLevel, previousLevel: levelBefore, xpGain: reward, tier: user?.account_tier ?? 0 }
            : null;

        // The bigger news comes last. The level 99 card is also last because it offers the
        // next step, and nothing may stand between that offer and the Prestige sheet.
        const shownMilestone = plan.milestone ? milestonePayload : null;
        showCelebrations(plan.levelModal === "skill99"
          ? [shownMilestone, levelModal]
          : [levelModal, shownMilestone]);

        if (plan.streakToast) {
          // The +50 credits for the first session of the day now prints in the reward
          // screen's ledger, so the toast only names the streak.
          afterCelebrations(() => addNotification({ type: "success", message: `${newStreak}-day streak` }));
        }

        // Ask for a review after a real "wow" moment — hitting level 99 on a
        // skill, crossing a lifetime focus-time milestone, or a rare drop —
        // never mid-session (this only ever runs after a completion) and never
        // on session 1 (maybeRequestReview enforces that itself). Waits for
        // any level-up/milestone modal above to have fully cleared first, so
        // it never competes with its own celebration for attention.
        const earnedReviewWorthyMoment =
          plan.levelModal !== null
          || (focus_milestones ?? []).length > 0
          || REVIEW_WORTHY_RARITIES.has(drop?.rarity?.toLowerCase());
        if (earnedReviewWorthyMoment) {
          afterCelebrations(() => setTimeout(() => {
            if (!prestigeWanted.current) maybeRequestReview();
          }, REVIEW_PROMPT_DELAY_MS));
        }

        // Reward was reduced or zeroed because this task's window overlapped
        // another completed one — surfaced so a genuine overlap doesn't look
        // like a shortfall with no explanation.
        if (plan.overlapToast) {
          afterCelebrations(() => addNotification({ type: "info", message: "Partial credit", detail: "This session overlapped another one" }));
        }
      };
      celebrationsRef.current[taskId] = celebrate;

      // Fallback for a reward screen nobody taps Continue on: the contract, the
      // held celebrations and the Live Activity must still get cleaned up.
      setTimeout(() => finishCompletion(taskId), FINISH_FALLBACK_MS);

      return res.data;
    } catch (err) {
      // No notification here: the reward screen explains every failure itself, with a message
      // and a button.
      // Re-thrown so the caller (RewardCeremony's handleCollect) knows the
      // completion genuinely failed and doesn't fall back to a fake reward
      // preview, then show the full celebration screen for a session the
      // server never actually marked complete.
      throw err;
    }
  }, [refreshToken, finishCompletion, addNotification, showCelebrations, afterCelebrations, markAchievementsUnseen, user?.streak, user?.level, user?.account_tier, user?.mastery]);

  const handleAbort = useCallback(async (taskId) => {
    try {
      await refreshToken();
      const oldStreak = user?.streak ?? 0;
      const res = await failTask(String(taskId));
      cancelSessionCompleteNotification(taskId);
      const [freshContracts] = await Promise.all([loadContracts(), fetchUser()]);
      if (freshContracts && freshContracts.length === 0) endSessionActivity();

      // Warn if the streak was wiped (not a grace-period drop). Same wording as
      // the backend's streakReaper push notification for an overnight miss —
      // one event, one voice, regardless of which path caused it.
      if (!res.data.grace_period && oldStreak > 0 && !res.data.streak_shield_used) {
        addNotification(streakLostToast(oldStreak));
      }
    } catch {
      addNotification({ type: "error", message: "Couldn't drop the task", detail: "Check your connection and try again" });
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
      addNotification({ type: "error", message: "Couldn't pause the session", detail: "Check your connection and try again" });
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
      addNotification({ type: "error", message: "Couldn't resume the session", detail: "Check your connection and try again" });
    }
  }, [refreshToken, addNotification, contracts]);

  // Saving how a session went is best-effort: nothing about the reward depends on
  // it, so a failure never shows the user an error. A server refusal (a 4xx other
  // than "slow down") would fail the same way again, so it stops there; anything
  // else (no signal, a timeout, a 5xx) gets exactly one more try after a pause.
  const handleSaveReflection = useCallback(async (taskId, data) => {
    const attemptSave = async () => {
      await refreshToken();
      await setSessionReflection(String(taskId), data);
    };

    try {
      await attemptSave();
    } catch (firstError) {
      const status = firstError.response?.status;
      const refusedForGood = status >= 400 && status < 500 && status !== 429;
      if (refusedForGood) return;

      await new Promise(resolve => setTimeout(resolve, REFLECTION_RETRY_MS));
      try {
        await attemptSave();
      } catch {
        // Optional data, so give up quietly.
      }
    }
  }, [refreshToken]);

  return (
    <TaskContext.Provider value={{
      contracts, loadContracts, removeContract, finishCompletion,
      notifications, addNotification, dismissNotification,
      levelUpData, dismissLevelUp,
      prestigeData, setPrestigeData,
      prestigeSkillName, openPrestige, closePrestige, prestigeFromCelebration,
      handleCreateTask, handleComplete, handleAbort, handlePause, handleResume,
      handleSaveReflection,
      deepFocus,
    }}>
      {children}
    </TaskContext.Provider>
  );
}

export const useTasks = () => useContext(TaskContext);
