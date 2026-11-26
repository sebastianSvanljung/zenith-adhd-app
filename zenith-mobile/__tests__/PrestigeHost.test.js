import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import PrestigeHost from "../src/components/PrestigeHost";
import { prestigeSkill } from "../src/services/api";

let mockSkillName = "Vitality";
let mockMastery = [];
const mockUser = {
  fetchUser:              jest.fn(),
  refreshToken:           jest.fn(() => Promise.resolve()),
  markAchievementsUnseen: jest.fn(),
};
const mockTasks = {
  closePrestige:   jest.fn(),
  addNotification: jest.fn(),
  setPrestigeData: jest.fn(),
};

jest.mock("../src/context/UserContext", () => ({ useUser: () => ({ user: { mastery: mockMastery }, ...mockUser }) }));
jest.mock("../src/context/TaskContext", () => ({ useTasks: () => ({ prestigeSkillName: mockSkillName, ...mockTasks }) }));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/services/api", () => ({ prestigeSkill: jest.fn() }));

// The sheet has its own tests; here it only needs to show what it was given and confirm.
jest.mock("../src/components/PrestigeSheet", () => {
  const { Text: Label, TouchableOpacity: Button } = require("react-native");
  return {
    __esModule: true,
    default: ({ skill, hasEverPrestiged, onConfirm, onClose }) => (
      <>
        <Label>{`sheet:${skill.skill_name}:${skill.prestige_level}:${hasEverPrestiged}`}</Label>
        <Button accessibilityLabel="confirm" onPress={() => { onConfirm().then(answer => { global.lastAnswer = answer; }); }} />
        <Button accessibilityLabel="close" onPress={onClose} />
      </>
    ),
  };
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockSkillName = "Vitality";
  mockMastery = [{ skill_name: "Vitality", prestige_level: 0 }];
  global.lastAnswer = undefined;
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

async function confirm() {
  await fireEvent.press(screen.getByLabelText("confirm"));
  await pass(0);
}

describe("PrestigeHost", () => {
  it("shows nothing until a prestige is asked for", async () => {
    mockSkillName = null;

    await render(<PrestigeHost />);

    expect(screen.queryByText(/sheet:/)).toBeNull();
    expect(mockUser.fetchUser).not.toHaveBeenCalled();
  });

  it("opens the sheet for that skill and closes it through the context", async () => {
    await render(<PrestigeHost />);

    expect(screen.getByText("sheet:Vitality:0:false")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("close"));
    expect(mockTasks.closePrestige).toHaveBeenCalled();
  });

  it("fetches the user rather than guessing when the skill is not loaded", async () => {
    mockMastery = [];

    await render(<PrestigeHost />);

    expect(screen.queryByText(/sheet:/)).toBeNull();
    expect(mockUser.fetchUser).toHaveBeenCalledTimes(1);
  });

  it("keeps showing the skill as it was after the user is refetched", async () => {
    const view = await render(<PrestigeHost />);

    mockMastery = [{ skill_name: "Vitality", prestige_level: 1 }];
    await view.rerender(<PrestigeHost />);

    expect(screen.getByText("sheet:Vitality:0:false")).toBeTruthy();
  });

  it("prestiges, refreshes, and opens the celebration only after the sheet has faded", async () => {
    prestigeSkill.mockResolvedValue({ data: {
      success: true, skill: { prestige_level: 1 }, drop: { credits_earned: 3500 }, redzoneImmunity: true, achievements_unlocked: ["second_ascent"],
    } });
    await render(<PrestigeHost />);

    await confirm();

    expect(prestigeSkill).toHaveBeenCalledWith("Vitality");
    expect(global.lastAnswer).toEqual({ ok: true });
    expect(mockUser.fetchUser).toHaveBeenCalled();
    expect(mockUser.markAchievementsUnseen).toHaveBeenCalled();
    expect(mockTasks.setPrestigeData).not.toHaveBeenCalled();

    await pass(700);
    expect(mockTasks.setPrestigeData).toHaveBeenCalledWith(expect.objectContaining({
      skillName: "Vitality", prestigeLevel: 1, previousPrestigeLevel: 0, creditReward: 3500, redzoneImmunity: true,
    }));
  });

  it("closes the sheet and says so when the skill was already prestiged", async () => {
    prestigeSkill.mockRejectedValue({ response: { data: { error: "REQUIREMENTS_NOT_MET" } } });
    await render(<PrestigeHost />);

    await confirm();

    expect(global.lastAnswer).toEqual({ ok: false, close: true });
    expect(mockTasks.addNotification).toHaveBeenCalledWith({ type: "info", message: "Vitality is already prestiged" });
  });

  it("keeps the sheet open with a message when the request fails", async () => {
    prestigeSkill.mockRejectedValue(new Error("offline"));
    await render(<PrestigeHost />);

    await confirm();

    expect(global.lastAnswer).toEqual({ ok: false, message: "That did not go through. Try again" });
    expect(mockTasks.setPrestigeData).not.toHaveBeenCalled();
  });
});
