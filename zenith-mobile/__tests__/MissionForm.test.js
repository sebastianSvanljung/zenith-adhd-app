import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import MissionForm from "../src/components/MissionForm";
import { getPermissionStatus, requestPermission, chooseApps, getSelectionCounts } from "../src/services/deepFocus";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(), impactAsync: jest.fn(), notificationAsync: jest.fn(),
  NotificationFeedbackType: {}, ImpactFeedbackStyle: {},
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  multiGet: jest.fn(() => new Promise(() => {})), multiSet: jest.fn(() => Promise.resolve()),
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
// One object for every render, as the real context gives: the form reloads when it changes.
jest.mock("../src/context/UserContext", () => {
  const context = { user: { account_tier: 0 }, refreshToken: () => Promise.resolve() };
  return { useUser: () => context };
});
jest.mock("../src/context/ScheduledSessionContext", () => ({ useScheduledSessions: () => ({ startLock: false }) }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../src/services/api", () => ({
  fetchTaskTemplates: jest.fn(() => Promise.resolve({
    data: [{ id: 1, task_name: "Gym", duration_minutes: 60, skill_name: "Vitality" }],
  })),
}));
jest.mock("../src/services/deepFocus", () => ({
  isDeepFocusAvailable: () => true,
  getPermissionStatus: jest.fn(),
  requestPermission: jest.fn(),
  chooseApps: jest.fn(),
  getSelectionCounts: jest.fn(),
  describeSelection: () => "3 apps",
}));
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/SkillPickerModal", () => ({ __esModule: true, default: () => null }));

const NOTHING = { apps: 0, categories: 0, websites: 0 };
const THREE_APPS = { apps: 3, categories: 0, websites: 0 };

beforeEach(() => {
  jest.clearAllMocks();
  getPermissionStatus.mockReturnValue("notDetermined");
  getSelectionCounts.mockReturnValue(NOTHING);
  requestPermission.mockResolvedValue("approved");
  chooseApps.mockResolvedValue(THREE_APPS);
});

async function openForm() {
  const onStart = jest.fn(() => Promise.resolve());
  await render(<MissionForm onStart={onStart} />);
  return onStart;
}

const flipSwitch = (value) => act(async () => {
  await fireEvent(screen.getByRole("switch"), "valueChange", value);
});
const type = (text) => fireEvent.changeText(screen.getByPlaceholderText("Today I'll focus on..."), text);
const begin = () => act(async () => {
  await fireEvent.press(screen.getByRole("button", { name: /^Begin / }));
});

describe("the start form", () => {
  it("starts an ordinary session with Deep Focus off", async () => {
    const onStart = await openForm();
    await type("Report");
    await begin();

    expect(onStart).toHaveBeenCalledWith({ taskName: "Report", durationMinutes: 30, skillName: expect.any(String), isDeepFocus: false });
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("asks for permission and apps on first switch-on, then starts a Deep Focus session", async () => {
    const onStart = await openForm();
    await flipSwitch(true);

    expect(requestPermission).toHaveBeenCalled();
    expect(chooseApps).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "3 apps chosen. Change apps" })).toBeTruthy();

    await type("Report");
    await begin();
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ isDeepFocus: true }));
  });

  it("stays off and says why when permission is refused", async () => {
    requestPermission.mockResolvedValue("denied");
    await openForm();
    await flipSwitch(true);

    expect(screen.getByRole("switch").props.value).toBe(false);
    expect(screen.getByRole("button", { name: "Screen Time access wasn't allowed. Try again" })).toBeTruthy();
    expect(chooseApps).not.toHaveBeenCalled();
  });

  it("stays off when nothing is chosen", async () => {
    chooseApps.mockResolvedValue(NOTHING);
    await openForm();
    await flipSwitch(true);

    expect(screen.getByRole("switch").props.value).toBe(false);
    expect(screen.getByRole("button", { name: "Nothing chosen yet. Choose apps" })).toBeTruthy();
  });

  it("says so when access was removed after apps were chosen", async () => {
    getSelectionCounts.mockReturnValue(THREE_APPS);
    getPermissionStatus.mockReturnValue("denied");
    await openForm();

    expect(screen.getByRole("button", { name: "Screen Time access is off. Allow again" })).toBeTruthy();
  });

  it("fills the form from a saved task", async () => {
    const onStart = await openForm();
    await fireEvent.press(screen.getByRole("button", { name: "Saved tasks" }));
    await fireEvent.press(screen.getByRole("button", { name: "Use template Gym, 60 minutes" }));
    await begin();

    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ taskName: "Gym", durationMinutes: 60, skillName: "Vitality" }));
  });
});
