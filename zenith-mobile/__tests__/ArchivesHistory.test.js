import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import ArchivesScreen from "../src/screens/ArchivesScreen";
import { fetchSummitHistory } from "../src/services/api";

let mockTier = 2;
const mockRefreshToken = () => Promise.resolve();

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-file-system", () => ({ File: jest.fn(), Paths: {} }));
jest.mock("expo-sharing", () => ({}));
jest.mock("../src/context/UserContext", () => ({
  useUser: () => ({ user: { id: 1, account_tier: mockTier, mastery: [] }, refreshToken: mockRefreshToken, planPending: false }),
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/components/ScreenHeader", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: ({ subtitle }) => <Label>{`header:${subtitle}`}</Label> };
});
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/ReflectionRow", () => ({ __esModule: true, default: () => null, REFLECTION_LEVELS: [] }));
jest.mock("../src/services/api", () => ({ fetchSummitHistory: jest.fn(), exportSessionsCsv: jest.fn() }));

// One session on each of the last `days` days.
function sessionsOverDays(days) {
  return Array.from({ length: days }, (_, index) => {
    const completed = new Date();
    completed.setDate(completed.getDate() - index);
    return { id: index + 1, title: `Session ${index + 1}`, minutes: 30, skill_name: "Learning", completed_at: completed.toISOString() };
  });
}

async function open(tier, days = 3) {
  mockTier = tier;
  fetchSummitHistory.mockResolvedValue({ data: sessionsOverDays(days) });
  await render(<ArchivesScreen navigation={{ goBack: jest.fn() }} />);
  await act(async () => {});
}

describe("History", () => {
  it.each([[0, "Last 7 days"], [1, "Last 90 days"], [2, "Last 12 months"]])("tells tier %i it shows the %s", async (tier, label) => {
    await open(tier);

    expect(screen.getByText(`header:${label}`)).toBeTruthy();
  });

  it("asks the server for every session in the window", async () => {
    await open(2);

    expect(fetchSummitHistory).toHaveBeenCalledWith(5000);
  });

  it("draws thirty days at first, and older ones on request", async () => {
    await open(2, 45);

    expect(screen.getByText("Session 30")).toBeTruthy();
    expect(screen.queryByText("Session 31")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Show older sessions"));

    expect(screen.getByText("Session 45")).toBeTruthy();
    expect(screen.queryByLabelText("Show older sessions")).toBeNull();
  });
});
