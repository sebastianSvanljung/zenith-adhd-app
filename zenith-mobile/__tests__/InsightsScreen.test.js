import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import InsightsScreen from "../src/screens/InsightsScreen";
import { fetchInsights } from "../src/services/api";

const mockUser = { account_tier: 1 };
jest.mock("../src/context/UserContext", () => {
  const refreshToken = () => Promise.resolve();
  return { useUser: () => ({ user: mockUser, refreshToken, planPending: false }) };
});
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/services/api", () => ({ fetchInsights: jest.fn() }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/components/ScreenHeader", () => ({ __esModule: true, default: () => null }));

const DATA = {
  usual_start_hour:     9,
  top_skill_this_month: "Learning",
  heatmap: [
    { date: "2026-12-09", focus_minutes: 30 },
    { date: "2026-12-10", focus_minutes: 0 },
  ],
  skill_breakdown:            null,
  total_focus_minutes:        1920,
  focus_milestones:           [{ minutes: 900 }],
  focus_milestone_thresholds: { 900: {}, 3000: {}, 6000: {} },
  reflection_patterns: {
    ready: true, rated_sessions: 12, headline: [],
    full: { time_of_day: [{ label: "Mornings", locked_in: 4, n: 6 }], skill: [], duration: [] },
  },
};

async function openInsights({ tier = 1, data = DATA } = {}) {
  mockUser.account_tier = tier;
  fetchInsights.mockResolvedValue({ data });
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  await render(<InsightsScreen navigation={navigation} />);
  await act(async () => {});
  return navigation;
}

describe("Insights", () => {
  it("shows what each number covers", async () => {
    await openInsights();

    expect(screen.getByText("last 30 days")).toBeTruthy();
    expect(screen.getByText("9 AM")).toBeTruthy();
    expect(screen.getByText("this month")).toBeTruthy();
    expect(screen.getByText("32h focused. 18h to go until 50h.")).toBeTruthy();
  });

  it("names no start hour until there are enough sessions", async () => {
    await openInsights({ data: { ...DATA, usual_start_hour: null } });

    expect(screen.getByText("after 5 sessions")).toBeTruthy();
  });

  it("gives PRO one row about ELITE", async () => {
    const navigation = await openInsights();
    await fireEvent.press(screen.getByText(/^ELITE adds 90 days/));

    expect(navigation.navigate).toHaveBeenCalledWith("Plan", { plan: "ELITE" });
    expect(screen.queryByText("See all counts")).toBeNull();
  });

  it("keeps ELITE's counts folded until asked", async () => {
    await openInsights({ tier: 2 });
    expect(screen.queryByText("4 of 6 Locked in")).toBeNull();

    await fireEvent.press(screen.getByText("See all counts"));

    expect(screen.getByText("4 of 6 Locked in")).toBeTruthy();
    expect(screen.queryByText(/^ELITE adds/)).toBeNull();
  });
});
