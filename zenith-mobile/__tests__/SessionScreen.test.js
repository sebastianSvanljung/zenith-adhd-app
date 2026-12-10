import React from "react";
import { StyleSheet } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import SessionScreen from "../src/screens/SessionScreen";
import { FINAL_SECONDS_RED, SESSION_TEXT } from "../src/constants/sessionLook";

const mockDeepFocus = { record: null, blockFailed: false, turnOn: jest.fn(), turnOff: jest.fn() };

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/context/UserContext", () => ({ useUser: () => ({ user: { account_tier: 0, streak: 12 } }) }));
jest.mock("../src/context/TaskContext", () => ({ useTasks: () => ({ deepFocus: mockDeepFocus }) }));
jest.mock("../src/services/deepFocus", () => ({
  getPermissionStatus: () => "approved",
  getSelectionCounts: () => ({ apps: 3, categories: 0, websites: 0 }),
  requestPermission: jest.fn(),
  chooseApps: jest.fn(),
  describeSelection: () => "3 apps",
}));
jest.mock("../src/components/RewardCeremony", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/RewardWash", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));

const NOW = Date.parse("2026-12-10T12:00:00Z");
const contractWith = (changes) => ({
  id: 7,
  title: "Read chapter 4",
  skill_name: "LEARNING",
  duration_minutes: 30,
  neural_mult: 1.25,
  estimated_xp: 25,
  created_at: new Date(NOW - 5 * 60 * 1000).toISOString(),
  deadline: new Date(NOW + 24 * 60 * 1000 + 10 * 1000).toISOString(),
  ...changes,
});

const handlers = { onComplete: jest.fn(), onAbort: jest.fn(), onPause: jest.fn(), onResume: jest.fn() };
const show = (changes) => render(<SessionScreen contract={contractWith(changes)} {...handlers} />);
const timerColor = (time) => StyleSheet.flatten(screen.getByText(time).props.style).color;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  mockDeepFocus.record = null;
});
afterEach(() => jest.useRealTimers());

describe("SessionScreen", () => {
  it("shows the skill, the time left and what the session pays", async () => {
    await show();

    expect(screen.getByText("Learning")).toBeTruthy();
    expect(screen.getByText("24:10")).toBeTruthy();
    expect(screen.getByText("left of 30 min")).toBeTruthy();
    expect(screen.getByText("+25 XP when you finish")).toBeTruthy();
    expect(screen.getByText("Peak hours, 1.25x XP")).toBeTruthy();
    expect(screen.queryByText("Deep Focus")).toBeNull();
  });

  it("names the streak before ending a session", async () => {
    await show();

    await fireEvent.press(screen.getByLabelText("End session early"));
    expect(screen.getByText("No XP or credits for this one, and your 12-day streak resets.")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Confirm end session"));
    expect(handlers.onAbort).toHaveBeenCalledWith(7);
  });

  it("offers to resume a paused session", async () => {
    await show({ paused_at: new Date(NOW - 20 * 1000).toISOString() });

    await fireEvent.press(screen.getByLabelText("Resume session"));

    expect(handlers.onResume).toHaveBeenCalledWith(7);
  });

  it("turns Deep Focus off after a second tap", async () => {
    mockDeepFocus.record = { sessionId: "7", turnedOff: false };
    await show();

    await fireEvent.press(screen.getByText("Turn off"));
    expect(mockDeepFocus.turnOff).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Open them"));

    expect(mockDeepFocus.turnOff).toHaveBeenCalledWith(7);
  });

  it("turns the timer red only for the last ten seconds", async () => {
    await show({ deadline: new Date(NOW + 11 * 1000).toISOString() });
    expect(timerColor("0:11")).toBe(SESSION_TEXT);
    await screen.unmount();

    await show({ deadline: new Date(NOW + 10 * 1000).toISOString() });
    expect(timerColor("0:10")).toBe(FINAL_SECONDS_RED);
  });
});
