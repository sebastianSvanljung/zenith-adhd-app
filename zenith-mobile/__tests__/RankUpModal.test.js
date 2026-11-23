import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import * as Haptics from "expo-haptics";
import LevelUpModal from "../src/components/LevelUpModal";

let mockReduceMotion = true;

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#22d3ee" }) }));
jest.mock("../src/hooks/useReducedMotion", () => ({
  useReducedMotion: () => mockReduceMotion,
  useReducedMotionResolved: () => mockReduceMotion,
}));
jest.mock("../src/utils/shareCard", () => ({ shareViewAsImage: jest.fn() }));
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));

beforeEach(() => {
  mockReduceMotion = true;
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

function open(level, previousLevel = level - 1, onDismiss = jest.fn()) {
  return render(<LevelUpModal data={{ type: "totalLevelUp", level, previousLevel, xpGain: 703 }} onDismiss={onDismiss} />);
}

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

describe("rank level-up card, the words", () => {
  it("names the rank and how far the next one is, on an ordinary step", async () => {
    await open(3);

    expect(screen.getByText("Drifter")).toBeTruthy();
    expect(screen.getByText("2 levels to Starter")).toBeTruthy();
    expect(screen.getByLabelText("Nice")).toBeTruthy();
    expect(screen.queryByText(/New rank/)).toBeNull();
  });

  it("announces a new rank, which one it is, and what comes after it", async () => {
    await open(5);

    expect(screen.getByText("New rank, 2 of 12")).toBeTruthy();
    expect(screen.getByLabelText("Starter")).toBeTruthy();
    expect(screen.getByText("Level 5. Next is Steady at 10")).toBeTruthy();
    expect(screen.getByLabelText("Keep going")).toBeTruthy();
  });

  it("plays the new-rank moment for a jump over a rank boundary", async () => {
    await open(6, 4);

    expect(screen.getByText("New rank, 2 of 12")).toBeTruthy();
    expect(screen.getByLabelText("Starter")).toBeTruthy();
  });

  it("states a fact when the final rank is reached", async () => {
    await open(100, 99);

    expect(screen.getByText("Level 100. You reached the top")).toBeTruthy();
    expect(screen.getByText("New rank, 12 of 12")).toBeTruthy();
  });

  it("is an ordinary step past the final rank", async () => {
    await open(101, 100);

    expect(screen.queryByText(/New rank/)).toBeNull();
    expect(screen.getByText("Level 101. Still climbing past the top")).toBeTruthy();
  });

  it("shows the new level in the disc", async () => {
    await open(3);

    expect(screen.getByLabelText("3")).toBeTruthy();
  });

  it("no longer carries the old template words", async () => {
    await open(3);

    expect(screen.queryByText("RANK LEVEL UP")).toBeNull();
    expect(screen.queryByText("tap to dismiss")).toBeNull();
    expect(screen.queryByText(/XP/)).toBeNull();
  });
});

describe("rank level-up card, arrivals", () => {
  it.each([5, 10, 15, 20, 30, 40, 50, 60, 75, 90, 100])("shows level %i with its arrival, under normal motion", async (level) => {
    mockReduceMotion = false;
    await open(level, level - 1);

    expect(screen.getByTestId("rankup-scrim")).toBeTruthy();
    expect(screen.getByLabelText("Keep going")).toBeTruthy();
  });

  it.each([5, 10, 15, 20, 30])("shows level %i complete, with nothing animating, under Reduce Motion", async (level) => {
    mockReduceMotion = true;
    await open(level, level - 1);

    expect(screen.getByLabelText("Keep going")).toBeTruthy();
  });

  it("lets a pass of time go by during an arrival without errors", async () => {
    mockReduceMotion = false;
    await open(15, 14);

    await pass(2500);

    expect(screen.getByLabelText("Keep going")).toBeTruthy();
  });
});

describe("rank level-up card, closing", () => {
  it("closes from the button", async () => {
    const onDismiss = jest.fn();
    await open(3, 2, onDismiss);

    await fireEvent.press(screen.getByLabelText("Nice"));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("closes from a tap anywhere on the overlay", async () => {
    const onDismiss = jest.fn();
    await open(3, 2, onDismiss);

    await fireEvent.press(screen.getByTestId("rankup-scrim"));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("does not close by itself", async () => {
    const onDismiss = jest.fn();
    await open(3, 2, onDismiss);

    await pass(60000);

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("shows nothing when there is nothing to celebrate", async () => {
    await render(<LevelUpModal data={null} onDismiss={jest.fn()} />);

    expect(screen.queryByTestId("rankup-scrim")).toBeNull();
  });
});

describe("rank level-up card, VoiceOver", () => {
  it("does not wrap the whole card in one button, so the title and button can be reached", async () => {
    await open(3);

    expect(screen.getByTestId("rankup-scrim").props.accessible).toBe(false);
    expect(screen.getByText("Drifter")).toBeTruthy();
    expect(screen.getByLabelText("Nice")).toBeTruthy();
  });

  it("closes on the two-finger escape gesture", async () => {
    const onDismiss = jest.fn();
    await open(3, 2, onDismiss);

    screen.getByTestId("rankup-scrim").props.onAccessibilityEscape();

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("tells a screen reader what happened, once", async () => {
    await open(5);
    await pass(3000);

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("New rank, 2 of 12. Starter. Level 5. Next is Steady at 10.");
  });

  it("announces a step by its level", async () => {
    await open(3);

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Level 3. Drifter. 2 levels to Starter.");
  });

  it("does not say the level twice when the sub line already names it", async () => {
    await open(101, 100);

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Tamiro. Level 101. Still climbing past the top.");
  });

  it("waits for the Reduce Motion setting before showing or announcing anything", async () => {
    mockReduceMotion = null;
    await open(3);

    expect(screen.queryByTestId("rankup-scrim")).toBeNull();
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });
});

describe("rank level-up card, haptics", () => {
  it("gives an ordinary step two light taps", async () => {
    await open(3);

    await pass(3000);

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
    expect(Haptics.impactAsync).toHaveBeenCalledWith("light");
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("gives a new rank more: two impacts and a success", async () => {
    await open(5);

    await pass(3000);

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith("success");
  });

  it("gives Tamiro five taps and ends on a heavy one", async () => {
    await open(100, 99);

    await pass(3000);

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(4);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith("heavy");
  });

  it("still gives the haptics under normal motion, at the snap", async () => {
    mockReduceMotion = false;
    await open(3);

    await pass(300);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();

    await pass(1000);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
  });
});
