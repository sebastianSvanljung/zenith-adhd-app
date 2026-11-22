import React from "react";
import { render, act } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import DropReveal from "../src/components/DropReveal";

const mockPlayer = { seekTo: jest.fn(() => Promise.resolve()), play: jest.fn() };

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("expo-audio", () => ({ useAudioPlayer: () => mockPlayer }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => false }));
jest.mock("../src/utils/shareCard", () => ({ shareViewAsImage: jest.fn() }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function open(rarity) {
  await render(<DropReveal drop={{ rarity, credits_earned: 120 }} onDone={jest.fn()} />);
}

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

describe("DropReveal timing against the sounds", () => {
  it("makes a Mythic wait 1090 ms, so its loudest moment lands on the flip", async () => {
    await open("Mythic");

    await pass(1080);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();

    await pass(20);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith("success");
  });

  it("starts the Mythic sound with the wait, not at the flip", async () => {
    await open("Mythic");

    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it("waits for the flip before playing a Legendary sound", async () => {
    await open("Legendary");

    await pass(800);
    expect(mockPlayer.play).not.toHaveBeenCalled();

    await pass(100);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  });

  it("gives the Mythic wait two quiet taps, at 350 and 750 ms", async () => {
    await open("Mythic");
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);

    await pass(360);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);

    await pass(400);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(3);
  });

  it("puts a Mythic's two heavy pulses 340 and 680 ms after the flip", async () => {
    await open("Mythic");
    await pass(1090);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();

    await pass(345);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);

    await pass(340);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
    expect(Haptics.impactAsync).toHaveBeenCalledWith("heavy");
  });

  it("puts a Legendary's one heavy pulse 450 ms after the flip", async () => {
    await open("Legendary");
    await pass(850);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();

    await pass(455);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });

  it("gives an Epic only the success tap, with no heavy pulses", async () => {
    await open("Epic");

    await pass(3000);

    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });
});
