import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import MoreScreen from "../src/screens/MoreScreen";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/components/SoftGlow", () => ({ __esModule: true, default: ({ children }) => children }));
jest.mock("../src/context/UserContext", () => ({
  useUser: () => ({ achievementsUnseen: false, releaseNotesUnseen: false, user: { account_tier: 0 }, refreshToken: jest.fn() }),
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#22d3ee" }) }));
jest.mock("../src/services/api", () => ({ fetchInviteCode: jest.fn() }));

const originalDev = global.__DEV__;
afterEach(() => { global.__DEV__ = originalDev; });

describe("MoreScreen developer section", () => {
  it("offers the debug previews in a development build", async () => {
    global.__DEV__ = true;
    const navigation = { navigate: jest.fn() };
    await render(<MoreScreen navigation={navigation} />);

    await fireEvent.press(screen.getByLabelText("Debug previews"));

    expect(navigation.navigate).toHaveBeenCalledWith("Debug");
  });

  it("never shows it in a release build", async () => {
    global.__DEV__ = false;
    await render(<MoreScreen navigation={{ navigate: jest.fn() }} />);

    expect(screen.queryByLabelText("Debug previews")).toBeNull();
    expect(screen.queryByText("Developer")).toBeNull();
  });

  it("keeps the regular rows in both cases", async () => {
    for (const dev of [true, false]) {
      global.__DEV__ = dev;
      const view = await render(<MoreScreen navigation={{ navigate: jest.fn() }} />);
      expect(screen.getByLabelText("Settings")).toBeTruthy();
      expect(screen.getByLabelText("Achievements")).toBeTruthy();
      await view.unmount();
    }
  });
});
