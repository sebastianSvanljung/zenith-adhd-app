import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import DashboardScreen from "../src/screens/DashboardScreen";

const mockOpenPrestige = jest.fn();

jest.mock("../src/context/UserContext", () => ({
  useUser: () => ({ user: { mastery: [{ skill_name: "Vitality", current_level: 99 }] }, fetchUser: jest.fn(), refreshToken: jest.fn() }),
}));
jest.mock("../src/context/TaskContext", () => ({
  useTasks: () => ({ contracts: [], handleCreateTask: jest.fn(), handleAbort: jest.fn(), addNotification: jest.fn(), openPrestige: mockOpenPrestige }),
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../src/services/api", () => ({ claimDailyChallenge: jest.fn() }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

// The rest of the screen is not what this is about.
jest.mock("../src/components/IconLabel", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/SocialEntryCard", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/StatHUD", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/MissionForm", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/ContractCard", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/DailyChallenge", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/ScheduledSessionCard", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/StreakStrip", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/SkillCard", () => {
  const { TouchableOpacity: Button } = require("react-native");
  return {
    __esModule: true,
    default: ({ skill, onPrestige }) => (
      <Button accessibilityLabel={`prestige ${skill.skill_name}`} onPress={() => onPrestige(skill.skill_name)} />
    ),
  };
});

describe("DashboardScreen, Prestige", () => {
  it("asks the app to open the Prestige sheet for the skill card that was pressed", async () => {
    await render(<DashboardScreen />);

    await fireEvent.press(screen.getByLabelText("prestige Vitality"));

    expect(mockOpenPrestige).toHaveBeenCalledWith("Vitality");
  });
});
