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

describe("MoreScreen", () => {
  it("shows the regular rows", async () => {
    await render(<MoreScreen navigation={{ navigate: jest.fn() }} />);

    for (const label of ["Achievements", "Insights", "History", "Invite a Friend", "Release Notes", "Settings"]) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
  });

  it("opens the screen of the row that is pressed", async () => {
    const navigation = { navigate: jest.fn() };
    await render(<MoreScreen navigation={navigation} />);

    await fireEvent.press(screen.getByLabelText("Settings"));

    expect(navigation.navigate).toHaveBeenCalledWith("Settings");
  });

  it("has no developer section", async () => {
    await render(<MoreScreen navigation={{ navigate: jest.fn() }} />);

    expect(screen.queryByText("Developer")).toBeNull();
    expect(screen.queryByLabelText("Debug previews")).toBeNull();
  });
});
