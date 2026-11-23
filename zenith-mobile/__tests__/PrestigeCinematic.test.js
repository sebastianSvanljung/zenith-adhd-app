import React from "react";
import { render, screen } from "@testing-library/react-native";
import PrestigeCinematic from "../src/components/PrestigeCinematic";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("expo-audio", () => ({ useAudioPlayer: () => ({ seekTo: jest.fn(() => Promise.resolve()), play: jest.fn() }) }));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#22d3ee" }) }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../src/utils/shareCard", () => ({ shareViewAsImage: jest.fn() }));

function open(props) {
  return render(<PrestigeCinematic skillName="Learning" prestigeLevel={1} creditReward={3500} redzoneImmunity onDismiss={jest.fn()} {...props} />);
}

describe("PrestigeCinematic, Red Zone immunity", () => {
  it("says which skill the immunity is for, on that skill's first prestige", async () => {
    await open({});

    expect(screen.getByText("Red Zone immunity")).toBeTruthy();
    expect(screen.getByText("For Learning")).toBeTruthy();
  });

  it("names whichever skill was prestiged", async () => {
    await open({ skillName: "Vitality" });

    expect(screen.getByText("For Vitality")).toBeTruthy();
  });

  it("does not repeat the immunity on a later prestige of the same skill", async () => {
    await open({ prestigeLevel: 2, redzoneImmunity: false });

    expect(screen.queryByText("Red Zone immunity")).toBeNull();
    expect(screen.getByText("Double XP")).toBeTruthy();
  });

  it("keeps the app's name off the screen until a picture is taken", async () => {
    await open({});

    expect(screen.getByText("TAMIRO", { includeHiddenElements: true }).props.style).toEqual(expect.arrayContaining([expect.objectContaining({ opacity: 0 })]));
  });
});
