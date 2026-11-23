import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import SkillCard from "../src/components/SkillCard";

jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

function card(skill, onPrestige = jest.fn()) {
  return render(<SkillCard skill={{ skill_name: "Vitality", current_xp: 10, next_level_xp: 100, ...skill }} onPrestige={onPrestige} />);
}

describe("SkillCard, an ordinary skill", () => {
  it("shows its level and a progress bar, and no prestige button", async () => {
    await card({ current_level: 40 });

    expect(screen.getByText("LVL 40")).toBeTruthy();
    expect(screen.queryByLabelText("Prestige Vitality")).toBeNull();
  });

  it("is one element for a screen reader, with the skill, level and how far along it is", async () => {
    await card({ current_level: 40, current_xp: 38 });

    expect(screen.getByLabelText("Vitality, level 40, 38 percent to the next level")).toBeTruthy();
  });

  it("shows no prestige mark", async () => {
    await card({ current_level: 30 });

    expect(screen.queryByText(/^[IVXL]+$/)).toBeNull();
  });
});

describe("SkillCard, ready to prestige", () => {
  it("replaces the bar with a solid Prestige button that has no icon", async () => {
    await card({ current_level: 99 });

    expect(screen.getByText("Prestige")).toBeTruthy();
    expect(screen.queryByText(/icon:/)).toBeNull();
  });

  it("opens the prestige step with the skill's name when pressed", async () => {
    const onPrestige = jest.fn();
    await card({ current_level: 99 }, onPrestige);

    await fireEvent.press(screen.getByLabelText("Prestige Vitality"));

    expect(onPrestige).toHaveBeenCalledWith("Vitality");
  });

  it("tells a screen reader what will happen, naming only what is true on every prestige", async () => {
    await card({ current_level: 99 });

    expect(screen.getByLabelText("Prestige Vitality").props.accessibilityHint)
      .toBe("Opens a confirmation. Vitality goes back to level 1 and gains a permanent XP bonus.");
  });

  it("says the skill is ready in the header, and leaves the button as its own stop", async () => {
    await card({ current_level: 99 });

    expect(screen.getByLabelText("Vitality, level 99, ready to prestige")).toBeTruthy();
  });
});

describe("SkillCard, a prestiged skill", () => {
  it.each([[1, "I"], [2, "II"], [3, "III"], [12, "XII"]])("shows prestige %i as %s", async (count, numeral) => {
    await card({ current_level: 1, current_xp: 0, prestige_level: count });

    expect(screen.getByText(numeral)).toBeTruthy();
  });

  it("tells a screen reader the prestige count in digits", async () => {
    await card({ current_level: 12, current_xp: 38, prestige_level: 2 });

    expect(screen.getByLabelText("Vitality, level 12, prestige 2, 38 percent to the next level")).toBeTruthy();
  });

  it("keeps the numeral when the skill is ready again", async () => {
    await card({ current_level: 99, prestige_level: 2 });

    expect(screen.getByText("II")).toBeTruthy();
    expect(screen.getByLabelText("Prestige Vitality")).toBeTruthy();
    expect(screen.getByLabelText("Vitality, level 99, prestige 2, ready to prestige")).toBeTruthy();
  });

  it("shows no prestige mark on a skill that was never prestiged", async () => {
    await card({ current_level: 30 });

    expect(screen.queryByLabelText(/prestige \d/)).toBeNull();
  });

  it("never mentions a boost, even for a skill the server still sends one for", async () => {
    await card({ current_level: 1, current_xp: 0, prestige_level: 1, prestige_boost_until: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString() });

    expect(screen.queryByText(/2x|until/i)).toBeNull();
  });
});
