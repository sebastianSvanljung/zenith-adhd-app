import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import Purchases from "react-native-purchases";
import SettingsScreen from "../src/screens/SettingsScreen";
import { deleteAccount } from "../src/services/api";
import * as deepFocusService from "../src/services/deepFocus";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("react-native-purchases", () => ({
  __esModule: true,
  default: { getOfferings: jest.fn(), showManageSubscriptions: jest.fn() },
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success", Error: "error" },
}));

const mockSignOut = jest.fn(() => Promise.resolve());
jest.mock("@clerk/clerk-expo", () => ({ useAuth: () => ({ signOut: mockSignOut }) }));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/components/ScreenHeader", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/services/api", () => ({ deleteAccount: jest.fn(() => Promise.resolve()), syncSubscription: jest.fn() }));
jest.mock("../src/services/deepFocus", () => ({
  ...jest.requireActual("../src/services/deepFocus"),
  isDeepFocusAvailable: jest.fn(),
  getPermissionStatus: jest.fn(),
  requestPermission: jest.fn(),
  chooseApps: jest.fn(),
  getSelectionCounts: jest.fn(),
}));

let mockRole = "FREE";
jest.mock("../src/context/UserContext", () => ({
  useUser: () => ({
    user: { role: mockRole, level: 12, email_address: "alex@example.com" },
    fetchUser: jest.fn(),
    refreshToken: () => Promise.resolve(),
  }),
}));

let mockTasks;
jest.mock("../src/context/TaskContext", () => ({ useTasks: () => mockTasks }));

const NOTHING = { apps: 0, categories: 0, websites: 0 };
const CHOSEN = { apps: 3, categories: 1, websites: 0 };

async function open() {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  await render(<SettingsScreen navigation={navigation} />);
  return navigation;
}

const press = async label => {
  await act(async () => { await fireEvent.press(screen.getByRole("button", { name: label })); });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRole = "FREE";
  mockTasks = { contracts: [], deepFocus: { record: null }, addNotification: jest.fn() };
  Purchases.getOfferings.mockResolvedValue({ current: { availablePackages: [] } });
  deepFocusService.isDeepFocusAvailable.mockReturnValue(true);
  deepFocusService.getPermissionStatus.mockReturnValue("approved");
  deepFocusService.getSelectionCounts.mockReturnValue(NOTHING);
});

describe("Settings, Deep Focus", () => {
  it("explains the steps and opens the app picker the first time", async () => {
    deepFocusService.getPermissionStatus.mockReturnValue("notDetermined");
    deepFocusService.requestPermission.mockResolvedValue("approved");
    deepFocusService.chooseApps.mockResolvedValue(CHOSEN);
    await open();

    expect(screen.getByText("Switch on Deep Focus Mode when you start a session.")).toBeTruthy();

    await press("Choose apps");

    expect(deepFocusService.requestPermission).toHaveBeenCalled();
    expect(deepFocusService.chooseApps).toHaveBeenCalled();
    expect(screen.getByText("3 apps, 1 category")).toBeTruthy();
  });

  it("shows what is chosen and lets it be changed", async () => {
    deepFocusService.getSelectionCounts.mockReturnValue(CHOSEN);
    deepFocusService.chooseApps.mockResolvedValue({ apps: 1, categories: 0, websites: 0 });
    await open();

    await press("Change apps");

    expect(screen.getByText("1 app")).toBeTruthy();
  });

  it("says when Screen Time access has been switched off", async () => {
    deepFocusService.getSelectionCounts.mockReturnValue(CHOSEN);
    deepFocusService.getPermissionStatus.mockReturnValue("denied");
    await open();

    expect(screen.getByText("Screen Time access is off")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Allow again" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Change apps" })).toBeNull();
  });

  it("keeps the app list fixed while a session is blocking", async () => {
    deepFocusService.getSelectionCounts.mockReturnValue(CHOSEN);
    mockTasks.contracts = [{ id: 7, deadline: new Date(Date.now() + 60000).toISOString() }];
    mockTasks.deepFocus = { record: { sessionId: "7", turnedOff: false } };
    await open();

    expect(screen.getByText("A session is running")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Change apps" })).toBeNull();
  });

  it("is left out where blocking is not available", async () => {
    deepFocusService.isDeepFocusAvailable.mockReturnValue(false);
    await open();

    expect(screen.queryByText("Deep Focus")).toBeNull();
  });
});

describe("Settings, account", () => {
  it("shows who is signed in and signs them out", async () => {
    await open();

    expect(screen.getByText("alex@example.com")).toBeTruthy();
    expect(screen.getByText("Level 12")).toBeTruthy();
    await press("Sign out");
    expect(mockSignOut).toHaveBeenCalled();
  });

  it("opens the legal pages", async () => {
    const navigation = await open();

    await press("Privacy Policy");

    expect(navigation.navigate).toHaveBeenCalledWith("Privacy");
  });

  it("deletes the account only after the second confirmation", async () => {
    await open();

    await press("Delete account");
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(screen.queryByText(/does not stop your/)).toBeNull();

    await press("Delete my account");

    expect(deleteAccount).toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalled();
  });

  it("can be backed out of", async () => {
    await open();
    await press("Delete account");

    await press("Keep my account");

    expect(screen.queryByText("Delete your account?")).toBeNull();
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it.each(["PRO", "ELITE"])("warns a %s subscriber that Apple keeps billing, and links to cancel", async role => {
    mockRole = role;
    await open();
    await press("Delete account");

    expect(screen.getByText(`Deleting does not stop your ${role} subscription. Cancel it with Apple first, or you keep paying.`)).toBeTruthy();

    await press("Manage subscription");

    expect(Purchases.showManageSubscriptions).toHaveBeenCalled();
    expect(deleteAccount).not.toHaveBeenCalled();
  });
});
