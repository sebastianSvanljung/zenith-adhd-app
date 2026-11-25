import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import SkillPickerModal from "../src/components/SkillPickerModal";
import { SKILLS, SKILL_INFO } from "../src/constants/skills";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("@expo/vector-icons", () => {
  const { Text } = require("react-native");
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

async function open(props = {}) {
  const handlers = { onSelect: jest.fn(), onClose: jest.fn() };
  await render(<SkillPickerModal visible selected="Vitality" {...handlers} {...props} />);
  return handlers;
}

describe("SkillPickerModal", () => {
  it("shows all twelve skills, each as a button with its name", async () => {
    await open();

    SKILLS.forEach(skillName => expect(screen.getByLabelText(skillName)).toBeTruthy());
    expect(screen.getByText("Choose a skill")).toBeTruthy();
    expect(screen.getByText("What this session trains")).toBeTruthy();
  });

  it("names the skills in sentence case, not capitals", async () => {
    await open();

    expect(screen.getByText("Logic Flow")).toBeTruthy();
    expect(screen.queryByText("LOGIC FLOW")).toBeNull();
  });

  it("marks the current skill as selected and gives it the check, and no other tile", async () => {
    await open();

    expect(screen.getByLabelText("Vitality").props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByLabelText("Learning").props.accessibilityState).toEqual({ selected: false });
    expect(screen.getAllByText("icon:checkmark")).toHaveLength(1);
  });

  it("tells a screen reader what each skill covers, using the first sentence", async () => {
    await open();

    expect(screen.getByLabelText("Logic Flow").props.accessibilityHint).toBe(SKILL_INFO["Logic Flow"].split(". ")[0]);
  });

  it("chooses and closes in the same tap, with a light haptic", async () => {
    const { onSelect, onClose } = await open();

    await fireEvent.press(screen.getByLabelText("Presence"));

    expect(onSelect).toHaveBeenCalledWith("Presence");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith("light");
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it("closes from the dimmed area, which is a labelled button", async () => {
    const { onClose } = await open();

    await fireEvent.press(screen.getByLabelText("Close"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("draws nothing when it is not visible", async () => {
    await open({ visible: false });

    expect(screen.queryByText("Choose a skill")).toBeNull();
  });
});
