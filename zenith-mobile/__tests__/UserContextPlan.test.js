import React from "react";
import { Text, TouchableOpacity } from "react-native";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { UserProvider, useUser } from "../src/context/UserContext";
import { fetchUser } from "../src/services/api";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
  removeItem: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-constants", () => ({ expoConfig: { version: "1.7.0" } }));
const mockAuth = { isLoaded: true, isSignedIn: true, userId: "user_one", getToken: jest.fn(() => Promise.resolve("token")), signOut: jest.fn() };
jest.mock("@clerk/clerk-expo", () => ({ useAuth: () => mockAuth }));
jest.mock("react-native-purchases", () => ({ __esModule: true, default: { logIn: jest.fn(() => Promise.resolve()) } }));
jest.mock("../src/services/api", () => ({ fetchUser: jest.fn(), createUser: jest.fn(), setAuthToken: jest.fn() }));
jest.mock("../src/services/notifications", () => ({ registerPushToken: jest.fn(() => Promise.resolve()) }));
jest.mock("../src/services/liveActivity", () => ({ updateStreakWidget: jest.fn() }));

const FREE = { data: { role: "FREE", account_tier: 0 } };
const PRO  = { data: { role: "PRO", account_tier: 1 } };

function Plan() {
  const { user, showPurchasedPlan, fetchUser: reload } = useUser();
  return (
    <>
      <Text>{`plan:${user?.role}`}</Text>
      <TouchableOpacity accessibilityLabel="buy" onPress={() => showPurchasedPlan({ role: "PRO", accountTier: 1 })} />
      <TouchableOpacity accessibilityLabel="reload" onPress={() => reload()} />
    </>
  );
}

async function press(label) {
  await act(async () => { await fireEvent.press(screen.getByLabelText(label)); });
}

describe("a plan just bought", () => {
  beforeEach(async () => {
    fetchUser.mockReset();
    fetchUser.mockResolvedValue(FREE);
    await render(<UserProvider><Plan /></UserProvider>);
    await act(async () => {});
  });

  it("shows at once, while the server still says free", async () => {
    expect(screen.getByText("plan:FREE")).toBeTruthy();

    await press("buy");

    expect(screen.getByText("plan:PRO")).toBeTruthy();
  });

  it("is not undone by a reload that is still behind", async () => {
    await press("buy");

    await press("reload");

    expect(screen.getByText("plan:PRO")).toBeTruthy();
  });

  it("hands over to the server once it agrees, so a later expiry shows", async () => {
    await press("buy");
    fetchUser.mockResolvedValue(PRO);
    await press("reload");
    expect(screen.getByText("plan:PRO")).toBeTruthy();

    fetchUser.mockResolvedValue(FREE);
    await press("reload");

    expect(screen.getByText("plan:FREE")).toBeTruthy();
  });
});
