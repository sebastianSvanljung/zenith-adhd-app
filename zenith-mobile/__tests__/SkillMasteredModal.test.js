import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from "react-native";
import * as Haptics from "expo-haptics";
import LevelUpModal from "../src/components/LevelUpModal";
import { shareViewAsImage } from "../src/utils/shareCard";

let mockReduceMotion = true;

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#22d3ee" }) }));
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/hooks/useReducedMotion", () => ({
  useReducedMotion: () => mockReduceMotion,
  useReducedMotionResolved: () => mockReduceMotion,
}));
jest.mock("../src/utils/shareCard", () => ({ shareViewAsImage: jest.fn(() => Promise.resolve()) }));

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

const VITALITY = { type: "skill99", skillName: "Vitality", previousLevel: 98, rankLevel: null, prestigeLevelBefore: 0 };

async function open(data = VITALITY) {
  const onDismiss     = jest.fn();
  const onPrestigeNow = jest.fn();
  await render(<LevelUpModal data={data} onDismiss={onDismiss} onPrestigeNow={onPrestigeNow} />);
  return { onDismiss, onPrestigeNow };
}

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

describe("level 99 card", () => {
  it("names the skill, shows level 99 and states what a prestige pays", async () => {
    await open();

    expect(screen.getByLabelText("Vitality")).toBeTruthy();
    expect(screen.getByLabelText("Level 99")).toBeTruthy();
    expect(screen.getByText("Mastered")).toBeTruthy();
    expect(screen.getByText("+10% Vitality XP, Red Zone immunity and 3,500 credits")).toBeTruthy();
  });

  it("says a skill prestiged before is mastered again", async () => {
    await open({ ...VITALITY, prestigeLevelBefore: 1 });

    expect(screen.getByText("Mastered again")).toBeTruthy();
    expect(screen.getByText("Vitality XP bonus +10% to +20%, and 3,500 credits")).toBeTruthy();
  });

  it("adds the rank line when the rank rose in the same session", async () => {
    await open({ ...VITALITY, rankLevel: 14 });

    expect(screen.getByText("Rank level 14 as well")).toBeTruthy();
  });

  it("hands the skill's name to Prestige now", async () => {
    const { onPrestigeNow, onDismiss } = await open();

    await fireEvent.press(screen.getByLabelText("Prestige now"));

    expect(onPrestigeNow).toHaveBeenCalledWith("Vitality");
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("closes from Later and from the dimmed area, but never by itself", async () => {
    const { onDismiss } = await open();

    await pass(10000);
    expect(onDismiss).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText("Later"));
    await fireEvent.press(screen.getByTestId("skill99-scrim"));
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it("only reports, with Later as the one button, when the skill has no name", async () => {
    await open({ ...VITALITY, skillName: null });

    expect(screen.getByLabelText("A skill")).toBeTruthy();
    expect(screen.queryByLabelText("Prestige now")).toBeNull();
    expect(screen.queryByText(/credits/)).toBeNull();
    expect(screen.getAllByLabelText("Later")).toHaveLength(1);
  });

  it("taps four times, three impacts and a success", async () => {
    await open();
    await pass(1000);

    expect(Haptics.impactAsync.mock.calls).toEqual([["heavy"], ["medium"], ["light"]]);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it("announces itself once", async () => {
    await open();
    await pass(3000);

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility.mock.calls[0][0]).toMatch(/^Mastered\. Vitality, level 99\./);
  });

  it("under Reduce Motion only fades the dimmer and card in", async () => {
    const springs = jest.spyOn(Animated, "spring");

    await open();

    expect(springs).not.toHaveBeenCalled();
    expect(screen.getByText("+10% Vitality XP, Red Zone immunity and 3,500 credits")).toBeTruthy();
    springs.mockRestore();
  });

  it("plays through under normal motion", async () => {
    mockReduceMotion = false;
    await open();

    await pass(3000);

    expect(screen.getByLabelText("Prestige now")).toBeTruthy();
  });

  it("shows only the achievement while the picture is taken, then restores the card", async () => {
    let finishSharing = () => {};
    shareViewAsImage.mockImplementationOnce(() => new Promise(resolve => { finishSharing = resolve; }));
    await open();

    await fireEvent.press(screen.getByLabelText("Share this achievement"));
    await pass(100);

    expect(shareViewAsImage).toHaveBeenCalledWith(expect.anything(), "Share your achievement");
    expect(screen.getByText("Level 99 reached")).toBeTruthy();

    await act(async () => { finishSharing(); });
    expect(screen.queryByText("Level 99 reached")).toBeNull();
  });
});
