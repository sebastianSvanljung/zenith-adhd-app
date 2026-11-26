import fs from "fs";
import path from "path";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { AccessibilityInfo, Animated } from "react-native";
import * as Haptics from "expo-haptics";
import PrestigeCinematic from "../src/components/PrestigeCinematic";
import { shareViewAsImage } from "../src/utils/shareCard";

let mockReduceMotion = true;
const mockPlayer = { seekTo: jest.fn(() => Promise.resolve()), play: jest.fn() };

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("expo-audio", () => ({ useAudioPlayer: () => mockPlayer }));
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

const SECOND_ASCENT = { key: "prestige_1", title: "Second Ascent", category: "Skills", lootRarity: "Epic" };

async function open(props = {}) {
  const onDismiss = jest.fn();
  await render(<PrestigeCinematic skillName="Learning" prestigeLevel={1} creditReward={3500} redzoneImmunity onDismiss={onDismiss} {...props} />);
  return { onDismiss };
}

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

const hapticCount = () => Haptics.impactAsync.mock.calls.length + Haptics.notificationAsync.mock.calls.length;

describe("PrestigeCinematic, what it says", () => {
  it("shows a first prestige with the bonus, the immunity, the credits and the achievement", async () => {
    await open({ achievements: [SECOND_ASCENT] });

    expect(screen.getByText("First prestige")).toBeTruthy();
    expect(screen.getByLabelText("+10% Learning XP, for good")).toBeTruthy();
    expect(screen.getByLabelText("Red Zone immunity, Learning only, 12 AM to 5 AM")).toBeTruthy();
    expect(screen.getByLabelText("+3,500 credits")).toBeTruthy();
    expect(screen.getByLabelText("Second Ascent, Achievement unlocked, Epic")).toBeTruthy();
    // The seal is drawing, so a screen reader hears the eyebrow instead.
    expect(screen.getByText("I", { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows how the bonus rose on a later prestige, with no immunity", async () => {
    await open({ prestigeLevel: 3, redzoneImmunity: false });

    expect(screen.getByText("Prestige 3")).toBeTruthy();
    expect(screen.getByLabelText("+30% Learning XP, up from +20%")).toBeTruthy();
    expect(screen.queryByText("Red Zone immunity")).toBeNull();
    expect(screen.queryByText(/Double/)).toBeNull();
  });

  it("leaves out the rows the server paid nothing for", async () => {
    await open({ creditReward: 0, redzoneImmunity: false, achievements: [] });

    expect(screen.queryByText(/credits/)).toBeNull();
    expect(screen.queryByText(/Achievement unlocked/)).toBeNull();
  });

  it("shows one achievement and counts the rest", async () => {
    const more = Array.from({ length: 8 }, (_, index) => ({ key: `sessions_${index}`, title: `Award ${index}`, category: "Sessions", lootRarity: null }));
    await open({ achievements: [...more, SECOND_ASCENT] });

    expect(screen.getByText("Second Ascent")).toBeTruthy();
    expect(screen.getByText("plus 8 more in Achievements")).toBeTruthy();
    expect(screen.queryByText("Award 0")).toBeNull();
  });

  it("is given the achievements by the app", () => {
    const appSource = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");

    expect(appSource).toContain("achievements={prestigeData?.achievements}");
  });
});

describe("PrestigeCinematic, how it behaves", () => {
  it("never closes by itself", async () => {
    const { onDismiss } = await open();

    await pass(10000);

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("closes from Continue", async () => {
    const { onDismiss } = await open();

    await fireEvent.press(screen.getByLabelText("Continue"));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("jumps to the end on a tap while playing, without closing or tapping again", async () => {
    mockReduceMotion = false;
    const { onDismiss } = await open();
    await pass(400);

    await fireEvent.press(screen.getByTestId("prestige-skip"));
    await pass(3000);

    expect(onDismiss).not.toHaveBeenCalled();
    expect(screen.queryByTestId("prestige-skip")).toBeNull();
    // Only the tap that had already happened; the rest were cancelled.
    expect(hapticCount()).toBe(1);
    // The sound still runs.
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it("stops offering to skip once it has finished", async () => {
    mockReduceMotion = false;
    await open();
    expect(screen.getByTestId("prestige-skip")).toBeTruthy();

    await pass(2500);

    expect(screen.queryByTestId("prestige-skip")).toBeNull();
  });

  it("starts the sound 110 ms in, so its loudest beat lands on the seal", async () => {
    mockReduceMotion = false;
    await open();

    await pass(100);
    expect(mockPlayer.play).not.toHaveBeenCalled();
    await pass(20);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it("gives five haptic taps", async () => {
    mockReduceMotion = false;
    await open();

    await pass(3000);

    expect(Haptics.impactAsync.mock.calls).toEqual([["light"], ["medium"], ["heavy"], ["medium"]]);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it("under Reduce Motion is complete at once, with the sound at the start and no spring", async () => {
    const springs = jest.spyOn(Animated, "spring");
    await open();

    await pass(0);

    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("prestige-skip")).toBeNull();
    expect(springs).not.toHaveBeenCalled();
    springs.mockRestore();
  });

  it("announces the whole celebration once", async () => {
    await open({ achievements: [SECOND_ASCENT] });
    await pass(3000);

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      "Learning, first prestige. Back to level 1. Everything else you earned stays. Plus 10 percent Learning XP, for good. "
      + "Red Zone immunity, Learning only, 12 AM to 5 AM. Plus 3,500 credits. Achievement unlocked: Second Ascent, Epic.",
    );
  });

  it("keeps the app's name off the screen until a picture is taken", async () => {
    await open();

    expect(screen.getByText("Tamiro", { includeHiddenElements: true }).props.style).toEqual(expect.arrayContaining([expect.objectContaining({ opacity: 0 })]));
    await fireEvent.press(screen.getByLabelText("Share your Prestige"));
    await pass(100);
    expect(shareViewAsImage).toHaveBeenCalledWith(expect.anything(), "Share your Prestige");
  });

  it("shows nothing when there is no prestige", async () => {
    await open({ skillName: undefined });

    expect(screen.queryByText("Continue")).toBeNull();
  });
});
