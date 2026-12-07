import React from "react";
import { renderHook, act } from "@testing-library/react-native";
import { TaskProvider, useTasks } from "../src/context/TaskContext";
import { completeTask } from "../src/services/api";
import { maybeRequestReview } from "../src/utils/reviewPrompt";

const mockUserContext = {
  user:                   { id: 1, external_id: "user_test", streak: 6, level: 13, mastery: [{ skill_name: "Vitality", prestige_level: 2 }] },
  fetchUser:              jest.fn(() => Promise.resolve()),
  refreshToken:           jest.fn(() => Promise.resolve()),
  markAchievementsUnseen: jest.fn(),
};

jest.mock("../src/context/UserContext", () => ({ useUser: () => mockUserContext }));
jest.mock("../src/services/api", () => ({
  fetchTasks: jest.fn(() => Promise.resolve({ data: [] })),
  completeTask: jest.fn(),
}));
jest.mock("../src/hooks/useDeepFocus", () => ({ useDeepFocus: () => ({}) }));
jest.mock("../src/services/liveActivity", () => ({ beginSessionActivity: jest.fn(), endSessionActivity: jest.fn() }));
jest.mock("../src/services/notifications", () => ({ scheduleSessionCompleteNotification: jest.fn(), cancelSessionCompleteNotification: jest.fn() }));
jest.mock("../src/utils/reviewPrompt", () => ({ recordSessionCompleted: jest.fn(), maybeRequestReview: jest.fn() }));

const LEVEL_99_WITH_MILESTONE = {
  reward: 500,
  leveledUp: true,
  newLevel: 14,
  skillHit99: true,
  skill_name: "Vitality",
  skill_progress: { level_before: 97, level_after: 99 },
  milestone: { days: 7, credits_earned: 150, loot: null, shield_unlocked: false },
  user: { streak: 7 },
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  completeTask.mockResolvedValue({ data: LEVEL_99_WITH_MILESTONE });
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

// A finished session, with the reward screen's Continue already tapped.
async function finishSession() {
  const { result } = await renderHook(() => useTasks(), { wrapper: TaskProvider });
  await act(async () => { await result.current.handleComplete(1); });
  await act(async () => { result.current.finishCompletion(1); });
  await pass(500);
  return result;
}

async function dismiss(result) {
  await act(async () => { result.current.dismissLevelUp(); });
  await pass(500);
}

describe("TaskContext, a skill reaching level 99", () => {
  it("shows the streak milestone first and the level 99 card last", async () => {
    const result = await finishSession();

    expect(result.current.levelUpData.type).toBe("milestone");
    await dismiss(result);

    expect(result.current.levelUpData).toEqual({
      type: "skill99", skillName: "Vitality", previousLevel: 97, rankLevel: 14, prestigeLevelBefore: 2,
    });
  });

  it("opens the Prestige sheet only after the card has closed and settled", async () => {
    const result = await finishSession();
    await dismiss(result);

    await act(async () => { result.current.prestigeFromCelebration("Vitality"); });
    expect(result.current.levelUpData).toBeNull();
    expect(result.current.prestigeSkillName).toBeNull();

    await pass(500);
    expect(result.current.prestigeSkillName).toBe("Vitality");
  });

  it("does not ask for a review on top of the Prestige sheet", async () => {
    const result = await finishSession();
    await dismiss(result);

    await act(async () => { result.current.prestigeFromCelebration("Vitality"); });
    await pass(3000);

    expect(maybeRequestReview).not.toHaveBeenCalled();
  });

  it("still asks for a review when the player chooses Later", async () => {
    const result = await finishSession();
    await dismiss(result);

    await dismiss(result);
    await pass(1000);

    expect(maybeRequestReview).toHaveBeenCalledTimes(1);
    expect(result.current.prestigeSkillName).toBeNull();
  });
});
