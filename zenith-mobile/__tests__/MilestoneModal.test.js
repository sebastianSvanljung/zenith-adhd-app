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
jest.mock("@expo/vector-icons", () => {
  const { Text } = require("react-native");
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});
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

const DAY_7  = { type: "milestone", days: 7, credits_earned: 150, loot: null, shield_unlocked: false };
const DAY_14 = { type: "milestone", days: 14, credits_earned: 300, loot: { rarity: "Rare", credits_earned: 350 }, shield_unlocked: false };
const DAY_30 = { type: "milestone", days: 30, credits_earned: 500, loot: { rarity: "Epic", credits_earned: 700 }, shield_unlocked: true };
const SHIELD_BACK = { type: "milestone", days: 30, credits_earned: 0, loot: null, shield_unlocked: true };
const DAY_100 = { type: "milestone", days: 100, credits_earned: 2500, loot: { rarity: "Mythic", credits_earned: 3500 }, shield_unlocked: false };

function open(data, onDismiss = jest.fn()) {
  return render(<LevelUpModal data={data} onDismiss={onDismiss} />);
}

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

describe("streak milestone card", () => {
  it("shows day 7 as credits only, with no drop and no shield", async () => {
    await open(DAY_7);

    expect(screen.getByLabelText("One week")).toBeTruthy();
    expect(screen.getByText("Milestone 1 of 5")).toBeTruthy();
    expect(screen.getByText("Credits")).toBeTruthy();
    expect(screen.queryByText(/drop/)).toBeNull();
    expect(screen.queryByText("Streak Shield")).toBeNull();
  });

  it.each([DAY_7, DAY_14, DAY_30, SHIELD_BACK, DAY_100])("puts a flame on every streak card, because it is a streak", async (data) => {
    await open(data);

    expect(screen.getByText("icon:flame", { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows day 14's Rare drop", async () => {
    await open(DAY_14);

    expect(screen.getByText("Rare drop")).toBeTruthy();
  });

  it("shows day 30's credits, Epic drop and the shield", async () => {
    await open(DAY_30);

    expect(screen.getByText("Credits")).toBeTruthy();
    expect(screen.getByText("Epic drop")).toBeTruthy();
    expect(screen.getByText("Streak Shield")).toBeTruthy();
    expect(screen.getByText("Covers one missed day")).toBeTruthy();
  });

  it("shows Shield is back with only the shield and no milestone label", async () => {
    await open(SHIELD_BACK);

    expect(screen.getByLabelText("Shield is back")).toBeTruthy();
    expect(screen.queryByText(/Milestone/)).toBeNull();
    expect(screen.queryByText("Credits")).toBeNull();
    expect(screen.getByText("Streak Shield")).toBeTruthy();
  });

  it("shows day 100 with its Mythic drop", async () => {
    await open(DAY_100);

    expect(screen.getByLabelText("One hundred days")).toBeTruthy();
    expect(screen.getByText("Mythic drop")).toBeTruthy();
    expect(screen.getByText("Milestone 5 of 5")).toBeTruthy();
  });

  it("closes from the button and from the overlay, but never by itself", async () => {
    const onDismiss = jest.fn();
    await open(DAY_7, onDismiss);

    await pass(60000);
    expect(onDismiss).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText("Keep going"));
    await fireEvent.press(screen.getByTestId("milestone-scrim"));
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it("offers Share, and keeps the app's name off the screen until a picture is taken", async () => {
    await open(DAY_14);

    expect(screen.getByLabelText("Share this milestone")).toBeTruthy();
    expect(screen.getByText("Tamiro", { includeHiddenElements: true }).props.style).toEqual(expect.arrayContaining([expect.objectContaining({ opacity: 0 })]));
  });

  it("does not wrap the card in one button, so VoiceOver can reach it", async () => {
    await open(DAY_30);

    expect(screen.getByTestId("milestone-scrim").props.accessible).toBe(false);
  });

  it("announces the milestone and what it paid, once", async () => {
    await open(DAY_14);
    await pass(3000);

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      "Milestone 2 of 5. Two weeks. Fourteen days in a row. 300 credits. Rare drop, 350 credits.",
    );
  });

  it("gives day 100 five haptic taps: four impacts and a success", async () => {
    await open(DAY_100);
    await pass(3000);

    expect(Haptics.impactAsync).toHaveBeenCalledTimes(4);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it("gives day 7 three haptic taps", async () => {
    await open(DAY_7);
    await pass(3000);

    expect(Haptics.impactAsync.mock.calls.length + Haptics.notificationAsync.mock.calls.length).toBe(3);
  });

  it.each([DAY_7, DAY_14, DAY_30, SHIELD_BACK, DAY_100])("plays every milestone under normal motion", async (data) => {
    mockReduceMotion = false;
    await open(data);

    await pass(3000);

    expect(screen.getByLabelText("Keep going")).toBeTruthy();
  });

  it("still sends a rank level-up to the rank card", async () => {
    await open({ type: "totalLevelUp", level: 3, previousLevel: 2 });

    expect(screen.getByTestId("rankup-scrim")).toBeTruthy();
  });
});
