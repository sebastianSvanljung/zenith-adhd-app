import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import RewardCeremony from "../src/components/RewardCeremony";

// Reduce Motion on means every animation lands on its final frame at once, so
// these tests check what the screen does (phases, retries, what it shows) and
// not how long it takes.
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success" },
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null, MaterialCommunityIcons: () => null }));
jest.mock("react-native-svg", () => {
  const Nothing = () => null;
  return { __esModule: true, default: Nothing, Defs: Nothing, RadialGradient: Nothing, Stop: Nothing, Circle: Nothing, Rect: Nothing };
});
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/components/AchievementMedallion", () => {
  const { Text } = require("react-native");
  return { __esModule: true, default: ({ achievementKey, accentColor }) => <Text>{`medal ${achievementKey} ${accentColor}`}</Text> };
});
jest.mock("../src/components/ReflectionRow", () => {
  const { Text } = require("react-native");
  return { __esModule: true, default: () => <Text>reflection row</Text> };
});

// The real DropReveal plays sound and runs its own suspense timers. The ceremony
// only cares that it is mounted, told to skip, and calls back when it is done.
let mockDropProps;
jest.mock("../src/components/DropReveal", () => {
  const { Text } = require("react-native");
  return {
    __esModule: true,
    default: (props) => {
      mockDropProps = props;
      return <Text>{`drop skipSuspense=${props.skipSuspense}`}</Text>;
    },
  };
});

const CONTRACT = {
  id: 7, title: "Write chapter", skill_name: "Logic Flow", duration_minutes: 25, neural_mult: 1,
};
const PLAIN_RESULT = { reward: 240, credits_earned: 25, credited_minutes: 25, neural_mult: 1 };

// Real timers on purpose: `await fireEvent.press(...)` waits for the button's
// async handler to finish, and the handler waits on a timer. Under fake timers
// that wait would never end. With Reduce Motion on, the screen's own waits are
// 0 ms; only the clock-skew retry waits (about half a second).
beforeEach(() => {
  jest.clearAllMocks();
  mockDropProps = undefined;
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

function renderCeremony({ onComplete, onFinished = jest.fn() }) {
  return render(
    <RewardCeremony contract={CONTRACT} skillColor="#818cf8" onComplete={onComplete} onFinished={onFinished} />,
  );
}

async function collect() {
  await fireEvent.press(screen.getByLabelText("Collect reward"));
}

function serverError(answer, extra = {}) {
  return Object.assign(new Error(answer), { response: { data: { error: answer, ...extra } } });
}

describe("RewardCeremony", () => {
  it("opens as an invitation: the session's title, how long it was, and one button to collect it", async () => {
    await renderCeremony({ onComplete: jest.fn() });

    expect(screen.getByText("Write chapter")).toBeTruthy();
    expect(screen.getByText(/25 minutes/)).toBeTruthy();
    expect(screen.getByText("Logic Flow")).toBeTruthy();
    expect(screen.queryByText(/^Level /)).toBeNull();
    expect(screen.getByLabelText("Collect reward")).toBeTruthy();
    expect(screen.queryByLabelText("Continue")).toBeNull();
  });

  it("collects the session once and shows the XP that the server decided", async () => {
    const onComplete = jest.fn().mockResolvedValue(PLAIN_RESULT);
    await renderCeremony({ onComplete });

    await collect();

    expect(await screen.findByLabelText("Continue")).toBeTruthy();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(7);
    expect(screen.getByLabelText("240 XP")).toBeTruthy();
    expect(screen.queryByLabelText("Collect reward")).toBeNull();
  });

  it("shows the skill level only once the reward is collected", async () => {
    const skill_progress = { level_before: 3, level_after: 4, fraction_before: 0.7, fraction_after: 0.2 };
    await renderCeremony({ onComplete: jest.fn().mockResolvedValue({ ...PLAIN_RESULT, skill_progress }) });
    expect(screen.queryByText(/^Level /)).toBeNull();

    await collect();

    expect(await screen.findByText("Level 4")).toBeTruthy();
    expect(screen.getByText("Level 5")).toBeTruthy();
    expect(screen.getByText("LEVEL UP")).toBeTruthy();
    expect(screen.getAllByText("Logic Flow")).toHaveLength(1);
    expect(await screen.findByLabelText("Continue")).toBeTruthy();
  });

  it("does not collect twice when the button is pressed again while the server is answering", async () => {
    let answer;
    const onComplete = jest.fn(() => new Promise(resolve => { answer = resolve; }));
    await renderCeremony({ onComplete });

    // Not awaited: the press only finishes once the server has answered.
    fireEvent.press(screen.getByLabelText("Collect reward"));
    expect(await screen.findByLabelText("Counting…")).toBeTruthy();
    expect(screen.queryByLabelText("Collect reward")).toBeNull();

    await act(async () => { answer(PLAIN_RESULT); });
    expect(await screen.findByLabelText("240 XP")).toBeTruthy();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("prints what was earned in the ledger, including the first-of-the-day bonus", async () => {
    const onComplete = jest.fn().mockResolvedValue({ ...PLAIN_RESULT, streak_bonus: 50, user: { streak: 4 } });
    await renderCeremony({ onComplete });

    await collect();

    expect(await screen.findByText("CREDITS")).toBeTruthy();
    expect(screen.getByText("DAY 4 · FIRST OF THE DAY")).toBeTruthy();
  });

  it("shows the reflection row once everything has played", async () => {
    await renderCeremony({ onComplete: jest.fn().mockResolvedValue(PLAIN_RESULT) });

    await collect();

    expect(await screen.findByText("reflection row")).toBeTruthy();
  });

  it("hands over exactly once however many times Continue is pressed", async () => {
    const onFinished = jest.fn();
    await renderCeremony({ onComplete: jest.fn().mockResolvedValue(PLAIN_RESULT), onFinished });
    await collect();

    const continueButton = await screen.findByLabelText("Continue");
    await fireEvent.press(continueButton);
    await fireEvent.press(continueButton);

    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  describe("when the collect does not go through", () => {
    it("says so plainly and lets the person try again, then shows the reward", async () => {
      const onComplete = jest.fn()
        .mockRejectedValueOnce(new Error("Network Error"))
        .mockResolvedValueOnce(PLAIN_RESULT);
      await renderCeremony({ onComplete });

      await collect();
      expect(screen.getByText("Couldn't reach the server. Tap to try again")).toBeTruthy();

      await fireEvent.press(screen.getByLabelText("Try again"));

      expect(onComplete).toHaveBeenCalledTimes(2);
      expect(await screen.findByLabelText("240 XP")).toBeTruthy();
      expect(screen.queryByText("Couldn't reach the server. Tap to try again")).toBeNull();
    });

    it("offers Continue instead of a retry when the reward was already collected", async () => {
      const onFinished = jest.fn();
      const onComplete = jest.fn().mockRejectedValue(serverError("TASK_ALREADY_COMPLETED"));
      await renderCeremony({ onComplete, onFinished });

      await collect();

      expect(screen.getByText("Already collected, your rewards are in")).toBeTruthy();
      expect(screen.queryByLabelText("Try again")).toBeNull();
      await fireEvent.press(screen.getByLabelText("Continue"));
      expect(onFinished).toHaveBeenCalledTimes(1);
    });

    it("quietly asks once more when the server says the phone's clock was a moment early", async () => {
      const onComplete = jest.fn()
        .mockRejectedValueOnce(serverError("TASK_NOT_YET_COMPLETE", { seconds_remaining: 1 }))
        .mockResolvedValueOnce(PLAIN_RESULT);
      await renderCeremony({ onComplete });

      await collect();

      expect(await screen.findByLabelText("240 XP")).toBeTruthy();
      expect(onComplete).toHaveBeenCalledTimes(2);
      expect(screen.queryByText("Couldn't reach the server. Tap to try again")).toBeNull();
    });

    it("gives up after that one retry rather than asking forever", async () => {
      const early = serverError("TASK_NOT_YET_COMPLETE", { seconds_remaining: 0 });
      const onComplete = jest.fn().mockRejectedValue(early);
      await renderCeremony({ onComplete });

      await collect();

      expect(await screen.findByLabelText("Try again")).toBeTruthy();
      expect(onComplete).toHaveBeenCalledTimes(2);
    });
  });

  it("shows each unlocked achievement as its own medal, in the colour the Awards screen gives it", async () => {
    const onComplete = jest.fn().mockResolvedValue({
      ...PLAIN_RESULT,
      achievements_unlocked: [
        { key: "sessions_50", title: "Locked In", category: "Sessions", lootRarity: "Rare" },
        { key: "peak_10", title: "Early Edge", category: "Rhythm", lootRarity: "Uncommon" },
      ],
    });
    await renderCeremony({ onComplete });

    await collect();

    expect(await screen.findByText("medal sessions_50 #7fd2cf")).toBeTruthy();
    expect(screen.getByText("medal peak_10 #f5c518")).toBeTruthy();
    expect(screen.getByText("Locked In")).toBeTruthy();
    expect(screen.getByLabelText("Achievement unlocked, Early Edge")).toBeTruthy();
  });

  describe("with a loot drop", () => {
    const RESULT_WITH_DROP = { ...PLAIN_RESULT, drop: { rarity: "Epic", credits_earned: 400 } };

    it("opens the drop before the ledger and the rating are added below it", async () => {
      await renderCeremony({ onComplete: jest.fn().mockResolvedValue(RESULT_WITH_DROP) });

      await collect();
      await screen.findByText("drop skipSuspense=false");

      expect(screen.queryByText("CREDITS")).toBeNull();
      expect(screen.queryByText("reflection row")).toBeNull();

      await act(async () => { mockDropProps.onDone(); });

      expect(await screen.findByText("CREDITS")).toBeTruthy();
      expect(await screen.findByText("reflection row")).toBeTruthy();
    });

    it("holds Continue back until the drop has finished, and shows Skip meanwhile", async () => {
      await renderCeremony({ onComplete: jest.fn().mockResolvedValue(RESULT_WITH_DROP) });

      await collect();

      expect(await screen.findByText("drop skipSuspense=false")).toBeTruthy();
      expect(screen.getByLabelText("Skip animation")).toBeTruthy();
      expect(screen.queryByLabelText("Continue")).toBeNull();

      await act(async () => { mockDropProps.onDone(); });
      expect(await screen.findByLabelText("Continue")).toBeTruthy();
      expect(screen.queryByLabelText("Skip animation")).toBeNull();
    });

    it("tells the drop to cut its suspense when Skip is pressed", async () => {
      await renderCeremony({ onComplete: jest.fn().mockResolvedValue(RESULT_WITH_DROP) });
      await collect();

      await fireEvent.press(await screen.findByLabelText("Skip animation"));

      expect(await screen.findByText("drop skipSuspense=true")).toBeTruthy();
    });

    it("does not show a drop stage for a session with no drop", async () => {
      await renderCeremony({ onComplete: jest.fn().mockResolvedValue(PLAIN_RESULT) });
      await collect();
      await screen.findByLabelText("Continue");

      expect(mockDropProps).toBeUndefined();
    });
  });
});
