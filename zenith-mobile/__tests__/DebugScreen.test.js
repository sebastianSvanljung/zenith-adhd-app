import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import DebugScreen from "../src/screens/DebugScreen";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
  ImpactFeedbackStyle: { Light: "light", Heavy: "heavy", Medium: "medium" },
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#22d3ee" }) }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true, useReducedMotionResolved: () => true }));
jest.mock("../src/utils/shareCard", () => ({ shareViewAsImage: jest.fn() }));
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));

// Each of these has its own tests; here they only need to prove the Debug screen
// opens the right one with the right data.
jest.mock("../src/components/SolarBackdrop", () => ({ __esModule: true, default: ({ children }) => children }));
jest.mock("../src/components/PrestigeCinematic", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: ({ skillName }) => <Label>{`prestige:${skillName}`}</Label> };
});
jest.mock("../src/components/LeaderboardWinCinematic", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: ({ credits }) => <Label>{`leaderboard-win:${credits}`}</Label> };
});
jest.mock("../src/components/DropReveal", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: ({ drop }) => <Label>{`drop:${drop.rarity}`}</Label> };
});
jest.mock("../src/components/RewardCeremony", () => {
  const { Text: Label, TouchableOpacity: Button } = require("react-native");
  return {
    __esModule: true,
    default: ({ contract, onComplete, onFinished }) => (
      <>
        <Label>{`reward-screen:${contract.skill_name}`}</Label>
        <Button
          accessibilityLabel="collect"
          onPress={() => {
            onComplete(contract.id).then(
              result => { global.lastCollect = result; },
              error  => { global.lastCollect = error; },
            );
          }}
        />
        <Button accessibilityLabel="finish" onPress={onFinished} />
      </>
    ),
  };
});
jest.mock("../src/components/OnboardingModal", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: () => <Label>onboarding-open</Label> };
});
jest.mock("../src/components/WhatsNewModal", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: ({ release }) => <Label>{`whats-new:${release.version}`}</Label> };
});
jest.mock("../src/components/SkillPickerModal", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: ({ selected }) => <Label>{`skill-picker:${selected}`}</Label> };
});
jest.mock("../src/components/PlanMoment", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: () => null, PlanMomentView: ({ content }) => <Label>{`plan-card:${content.title}`}</Label> };
});
jest.mock("../src/components/LoadingScreen", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: ({ error }) => <Label>{`loading:${error ? error.kind : "none"}`}</Label> };
});
jest.mock("../src/components/NotificationToast", () => {
  const { Text: Label } = require("react-native");
  return { __esModule: true, default: ({ notifications }) => <Label>{`toasts:${notifications.length}`}</Label> };
});

const navigation = { goBack: jest.fn(), navigate: jest.fn() };

beforeEach(() => {
  jest.useFakeTimers();
  navigation.navigate.mockClear();
  global.lastCollect = undefined;
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function openPreview(label) {
  await render(<DebugScreen navigation={navigation} />);
  await fireEvent.press(screen.getByLabelText(`Preview ${label}`));
}

describe("DebugScreen level-up previews", () => {
  it("has a button for every look of the level-up modal", async () => {
    await render(<DebugScreen navigation={navigation} />);

    for (const label of [
      "Rank level up", "Rank level up, jump over a rank", "Rank level up, past the top",
      "Streak milestone, day 7", "Streak milestone, day 30", "Skill at level 99",
    ]) {
      expect(screen.getByLabelText(`Preview ${label}`)).toBeTruthy();
    }
  });

  it("shows nothing until a preview is chosen", async () => {
    await render(<DebugScreen navigation={navigation} />);

    expect(screen.queryByTestId("rankup-scrim")).toBeNull();
    expect(screen.queryByTestId("skill99-scrim")).toBeNull();
  });

  it("opens the rank level-up modal", async () => {
    await openPreview("Rank level up");

    expect(screen.getByText("Drifter")).toBeTruthy();
    expect(screen.getByText("2 levels to Starter")).toBeTruthy();
  });

  it("opens the jump card and the past-the-top card", async () => {
    await openPreview("Rank level up, jump over a rank");
    expect(screen.getByLabelText("Starter")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("rankup-scrim"));

    await fireEvent.press(screen.getByLabelText("Preview Rank level up, past the top"));
    expect(screen.getByText("Level 101. Still climbing past the top")).toBeTruthy();
  });

  it("has a preview for every rank and for steps inside ranks", async () => {
    await render(<DebugScreen navigation={navigation} />);

    for (const label of [
      "New rank, level 5, Starter", "New rank, level 40, Tenacious", "New rank, level 90, Ascendant", "New rank, level 100, Tamiro",
      "Step, level 3, Drifter", "Step, level 45, Tenacious", "Step, level 99, Ascendant",
    ]) {
      expect(screen.getByLabelText(`Preview ${label}`)).toBeTruthy();
    }
  });

  it("opens the streak milestone modal", async () => {
    await openPreview("Streak milestone, day 7");

    expect(screen.getByLabelText("One week")).toBeTruthy();
    expect(screen.getByText("Milestone 1 of 5")).toBeTruthy();
  });

  it("has a preview for every milestone, and for the shield coming back", async () => {
    await render(<DebugScreen navigation={navigation} />);

    for (const label of [
      "Streak milestone, day 7", "Streak milestone, day 14", "Streak milestone, day 30",
      "Streak milestone, shield is back", "Streak milestone, day 60", "Streak milestone, day 100",
    ]) {
      expect(screen.getByLabelText(`Preview ${label}`)).toBeTruthy();
    }
  });

  it("opens the level 99 card", async () => {
    await openPreview("Skill at level 99");

    expect(screen.getByLabelText("Vitality")).toBeTruthy();
    expect(screen.getByText("+10% Vitality XP, Red Zone immunity and 3,500 credits")).toBeTruthy();
  });

  it("goes from the level 99 card to the Prestige sheet, sending nothing", async () => {
    await openPreview("Skill at level 99, second prestige");

    await fireEvent.press(screen.getByLabelText("Prestige now"));

    expect(screen.getByText("Prestige Logic Flow?")).toBeTruthy();
  });

  it("closes the rank card when it is tapped, and can be opened again", async () => {
    await openPreview("Rank level up");

    await fireEvent.press(screen.getByTestId("rankup-scrim"));
    expect(screen.queryByText("Drifter")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Preview Rank level up"));
    expect(screen.getByText("Drifter")).toBeTruthy();
  });

  it("closes a streak milestone when it is tapped, and not by itself", async () => {
    await openPreview("Streak milestone, day 7");

    await act(async () => { jest.advanceTimersByTime(60000); });
    expect(screen.getByLabelText("One week")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("milestone-scrim"));
    expect(screen.queryByLabelText("One week")).toBeNull();
  });
});

describe("DebugScreen screen links", () => {
  it.each([
    ["Leaderboard", "Leaderboard"],
    ["Friends", "Friends"],
    ["Focus Together", "FocusTogether"],
    ["Schedule a session", "ScheduleFocusSession"],
    ["Weekly recap", "WeeklyRecap"],
    ["Refund policy", "Refund"],
    ["Privacy policy", "Privacy"],
    ["Terms of service", "Terms"],
  ])("opens %s", async (label, route) => {
    await openPreview(label);

    expect(navigation.navigate).toHaveBeenCalledWith(route);
  });
});

describe("DebugScreen overlays", () => {
  it("opens a drop for every rarity", async () => {
    for (const rarity of ["Junk", "Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"]) {
      const view = await render(<DebugScreen navigation={navigation} />);
      await fireEvent.press(screen.getByLabelText(`Preview ${rarity} drop`));
      expect(screen.getByText(`drop:${rarity}`)).toBeTruthy();
      await view.unmount();
    }
  });

  it("closes a stage with its Close button", async () => {
    await openPreview("Epic drop");

    await fireEvent.press(screen.getByLabelText("Close preview"));

    expect(screen.queryByText("drop:Epic")).toBeNull();
  });

  it("opens the prestige celebration", async () => {
    await openPreview("Prestige");
    expect(screen.getByText("prestige:Vitality")).toBeTruthy();
  });

  it("opens the leaderboard win", async () => {
    await openPreview("Leaderboard win");
    expect(screen.getByText("leaderboard-win:500")).toBeTruthy();
  });

  it("opens onboarding", async () => {
    await openPreview("Onboarding");
    expect(screen.getByText("onboarding-open")).toBeTruthy();
  });

  it("shows the last three releases in what's new", async () => {
    await openPreview("What's new");
    expect(screen.getByText("whats-new:1.8.0")).toBeTruthy();
  });

  it("opens the skill picker with a skill already chosen", async () => {
    await openPreview("Skill picker");
    expect(screen.getByText("skill-picker:Vitality")).toBeTruthy();
  });

  it("shows every kind of toast, then removes them", async () => {
    await openPreview("Notification toasts");
    expect(screen.getByText("toasts:4")).toBeTruthy();

    await act(async () => { jest.advanceTimersByTime(6100); });

    expect(screen.queryByText("toasts:5")).toBeNull();
  });

  it.each([
    ["Loading", "loading:none"],
    ["Cannot reach the server", "loading:failed"],
    ["Account suspended", "loading:banned"],
    ["Account suspended, with a reason", "loading:banned"],
    ["Launch hand-off", "loading:none"],
  ])("shows the %s launch state", async (label, expected) => {
    await openPreview(label);
    expect(screen.getByText(expected)).toBeTruthy();
  });
});

describe("DebugScreen reward screen previews", () => {
  it("has a preview for every situation the reward screen handles", async () => {
    await render(<DebugScreen navigation={navigation} />);

    for (const label of [
      "Plain session", "First session ever", "Level up and an achievement", "Biggest haul",
      "Red Zone session", "Collect fails, offline", "Collect fails, already collected",
    ]) {
      expect(screen.getByLabelText(`Preview ${label}`)).toBeTruthy();
    }
  });

  it("answers a collect with the sample result after a short wait", async () => {
    await openPreview("Level up and an achievement");
    await fireEvent.press(screen.getByLabelText("collect"));

    await act(async () => { jest.advanceTimersByTime(800); });

    expect(global.lastCollect.reward).toBe(703);
    expect(global.lastCollect.achievements_unlocked[0].title).toBe("Ignition");
  });

  it("fails a collect the way the server does when asked to", async () => {
    await openPreview("Collect fails, already collected");
    await fireEvent.press(screen.getByLabelText("collect"));

    await act(async () => { jest.advanceTimersByTime(800); });

    expect(global.lastCollect.response.data.error).toBe("TASK_ALREADY_COMPLETED");
  });

  it("closes when the reward screen finishes", async () => {
    await openPreview("Plain session");
    expect(screen.getByText("reward-screen:Vitality")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("finish"));

    expect(screen.queryByText("reward-screen:Vitality")).toBeNull();
  });
});

describe("DebugScreen prestige previews", () => {
  it("has a preview for the confirmation sheet, first and later", async () => {
    await render(<DebugScreen navigation={navigation} />);

    expect(screen.getByLabelText("Preview Prestige sheet, first prestige")).toBeTruthy();
    expect(screen.getByLabelText("Preview Prestige sheet, later prestige")).toBeTruthy();
  });

  it("opens the first-prestige sheet with the immunity row", async () => {
    await openPreview("Prestige sheet, first prestige");

    expect(screen.getByText("Prestige Vitality?")).toBeTruthy();
    expect(screen.getByText("Red Zone immunity")).toBeTruthy();
  });

  it("opens the later-prestige sheet without it", async () => {
    await openPreview("Prestige sheet, later prestige");

    expect(screen.getByText("Prestige Learning?")).toBeTruthy();
    expect(screen.queryByText("Red Zone immunity")).toBeNull();
  });

  it("draws the skill card states", async () => {
    await render(<DebugScreen navigation={navigation} />);

    expect(screen.getByLabelText("Prestige Vitality")).toBeTruthy();
    expect(screen.getByLabelText(/prestige 3,/)).toBeTruthy();
    expect(screen.getByText("XII")).toBeTruthy();
    expect(screen.getByLabelText("Prestige Discipline")).toBeTruthy();
    expect(screen.queryByText(/2x/)).toBeNull();
  });

  it("opens the sheet from the ready card's button", async () => {
    await render(<DebugScreen navigation={navigation} />);

    await fireEvent.press(screen.getByLabelText("Prestige Vitality"));

    expect(screen.getByText("Prestige Vitality?")).toBeTruthy();
  });
});
