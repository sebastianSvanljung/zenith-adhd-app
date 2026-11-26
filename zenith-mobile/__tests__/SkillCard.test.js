import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import SkillCard from "../src/components/SkillCard";

const mockIcons = jest.fn();

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: (props) => { mockIcons(props); return null; } }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

beforeEach(() => mockIcons.mockClear());

function card(skill, onPrestige = jest.fn()) {
  return render(<SkillCard skill={{ skill_name: "Vitality", current_xp: 10, next_level_xp: 100, ...skill }} onPrestige={onPrestige} accentColor="#7fd2cf" />);
}

describe("SkillCard, an ordinary skill", () => {
  it("shows its name in normal capitals and its level, and no prestige button", async () => {
    await card({ current_level: 40 });

    expect(screen.getByText("Vitality")).toBeTruthy();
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

describe("SkillCard, an untrained skill", () => {
  it("says it is not trained yet", async () => {
    await card({ current_level: 1, current_xp: 0 });

    expect(screen.getByLabelText("Vitality, level 1, not trained yet")).toBeTruthy();
  });

  it("draws its glyph in the skill's own colour at full strength", async () => {
    await card({ current_level: 1, current_xp: 0 });

    expect(mockIcons).toHaveBeenLastCalledWith(expect.objectContaining({ color: "#4ade80", size: 28 }));
    expect(JSON.stringify(screen.toJSON())).not.toContain("\"opacity\"");
  });
});

describe("SkillCard, ready to prestige", () => {
  it("is one button that says Prestige", async () => {
    await card({ current_level: 99 });

    expect(screen.getByText("Prestige")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Prestige Vitality" })).toBeTruthy();
  });

  it("opens the prestige step with the skill's name when pressed", async () => {
    const onPrestige = jest.fn();
    await card({ current_level: 99 }, onPrestige);

    await fireEvent.press(screen.getByLabelText("Prestige Vitality"));

    expect(onPrestige).toHaveBeenCalledWith("Vitality");
  });

  it("tells a screen reader the level and what will happen, naming only what is true on every prestige", async () => {
    await card({ current_level: 99 });

    expect(screen.getByLabelText("Prestige Vitality").props.accessibilityHint)
      .toBe("Level 99. Opens a confirmation. Vitality goes back to level 1 and gains a permanent XP bonus.");
  });

  it("takes the theme accent for Resolve, whose red reads as an error", async () => {
    await card({ skill_name: "Resolve", current_level: 99 });

    expect(mockIcons).toHaveBeenLastCalledWith(expect.objectContaining({ color: "#7fd2cf" }));
  });
});

describe("SkillCard, a prestiged skill", () => {
  it.each([[1, "I"], [2, "II"], [3, "III"], [12, "XII"], [38, "38"]])("shows prestige %i as %s", async (count, mark) => {
    await card({ current_level: 1, current_xp: 0, prestige_level: count });

    expect(screen.getByText(mark)).toBeTruthy();
  });

  it("tells a screen reader the prestige count in digits", async () => {
    await card({ current_level: 12, current_xp: 38, prestige_level: 2 });

    expect(screen.getByLabelText("Vitality, level 12, prestige 2, 38 percent to the next level")).toBeTruthy();
  });

  it("keeps the numeral when the skill is ready again", async () => {
    await card({ current_level: 99, prestige_level: 2 });

    expect(screen.getByText("II")).toBeTruthy();
    expect(screen.getByLabelText("Prestige Vitality").props.accessibilityHint).toMatch(/^Level 99\. Prestige 2\./);
  });

  it("never mentions a boost, even for a skill the server still sends one for", async () => {
    await card({ current_level: 1, current_xp: 0, prestige_level: 1, prestige_boost_until: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString() });

    expect(screen.queryByText(/2x|until/i)).toBeNull();
  });
});
