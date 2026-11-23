import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import SkillCard from "../src/components/SkillCard";

jest.mock("@expo/vector-icons", () => {
  const { Text } = require("react-native");
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

const IN_THREE_HOURS = () => new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();

function card(skill, onPrestige = jest.fn()) {
  return render(<SkillCard skill={{ skill_name: "Vitality", current_xp: 10, next_level_xp: 100, ...skill }} onPrestige={onPrestige} />);
}

describe("SkillCard, an ordinary skill", () => {
  it("shows its level and a progress bar, and no prestige button", async () => {
    await card({ current_level: 40 });

    expect(screen.getByText("LVL 40")).toBeTruthy();
    expect(screen.queryByLabelText("Prestige Vitality")).toBeNull();
  });
});

describe("SkillCard, ready to prestige", () => {
  it("replaces the bar with a solid Prestige button", async () => {
    await card({ current_level: 99 });

    expect(screen.getByText("Prestige")).toBeTruthy();
    expect(screen.getByText("icon:arrow-up-circle")).toBeTruthy();
  });

  it("opens the prestige step with the skill's name when pressed", async () => {
    const onPrestige = jest.fn();
    await card({ current_level: 99 }, onPrestige);

    await fireEvent.press(screen.getByLabelText("Prestige Vitality"));

    expect(onPrestige).toHaveBeenCalledWith("Vitality");
  });

  it("tells a screen reader what will happen, with the skill named", async () => {
    await card({ current_level: 99 });

    expect(screen.getByLabelText("Prestige Vitality").props.accessibilityHint)
      .toBe("Opens a confirmation. Vitality goes back to level 1, and you get Double XP for 24 hours, a stacking XP bonus and Red Zone immunity for Vitality.");
  });
});

describe("SkillCard, a prestiged skill", () => {
  it("shows the prestige count as a roman numeral, not a symbol and a digit", async () => {
    await card({ current_level: 1, current_xp: 0, prestige_level: 2 });

    expect(screen.getByText("II")).toBeTruthy();
    expect(screen.getByLabelText("Prestige 2")).toBeTruthy();
    expect(screen.queryByText(/✦/)).toBeNull();
  });

  it("shows the Double XP boost while it lasts", async () => {
    await card({ current_level: 1, current_xp: 0, prestige_level: 1, prestige_boost_until: IN_THREE_HOURS() });

    expect(screen.getByText(/^2x XP until/)).toBeTruthy();
    expect(screen.getByText("icon:flash")).toBeTruthy();
  });

  it("shows no boost once it has ended", async () => {
    await card({ current_level: 1, current_xp: 0, prestige_level: 1, prestige_boost_until: new Date(Date.now() - 1000).toISOString() });

    expect(screen.queryByText(/2x XP/)).toBeNull();
  });

  it("shows no prestige mark on a skill that was never prestiged", async () => {
    await card({ current_level: 30 });

    expect(screen.queryByLabelText(/^Prestige \d/)).toBeNull();
  });
});
