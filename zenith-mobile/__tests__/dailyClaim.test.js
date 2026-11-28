import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import DashboardScreen from "../src/screens/DashboardScreen";
import { claimDailyChallenge } from "../src/services/api";

const mockUser = { sessions_today: 2, daily_challenge_index: 0, daily_challenge_reward: 50, mastery: [] };

jest.mock("../src/context/UserContext", () => ({
  useUser: () => ({ user: mockUser, fetchUser: jest.fn(), refreshToken: () => Promise.resolve() }),
}));
jest.mock("../src/context/TaskContext", () => ({
  useTasks: () => ({ contracts: [], handleCreateTask: jest.fn(), handleAbort: jest.fn(), addNotification: jest.fn(), openPrestige: jest.fn() }),
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../src/services/api", () => ({ claimDailyChallenge: jest.fn() }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

// Only the daily challenge is real here; the rest of Home is not what this is about.
jest.mock("../src/components/IconLabel", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/SocialEntryCard", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/StatHUD", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/MissionForm", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/ContractCard", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/ScheduledSessionCard", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/StreakStrip", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/SkillCard", () => ({ __esModule: true, default: () => null }));

async function claim() {
  await render(<DashboardScreen />);
  await fireEvent.press(screen.getByLabelText("Claim daily challenge reward"));
}

describe("claiming the daily challenge", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows it as claimed when the server pays the reward", async () => {
    claimDailyChallenge.mockResolvedValue({ data: { credits_earned: 50 } });

    await claim();

    expect(screen.getByText("✓ CLAIMED")).toBeTruthy();
  });

  it("shows it as claimed when the server says it was already claimed", async () => {
    claimDailyChallenge.mockRejectedValue({ response: { status: 409 } });

    await claim();

    expect(screen.getByText("✓ CLAIMED")).toBeTruthy();
  });

  it("keeps the Claim button when the claim fails, so it can be tried again", async () => {
    claimDailyChallenge.mockRejectedValue(new Error("Network Error"));

    await claim();

    expect(screen.queryByText("✓ CLAIMED")).toBeNull() 
    
    expect(screen.getByLabelText("Claim daily challenge reward")).toBeTruthy();
  });
});
