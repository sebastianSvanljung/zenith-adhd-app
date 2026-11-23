import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import PrestigeSheet, { HOLD_MS } from "../src/components/PrestigeSheet";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("@expo/vector-icons", () => {
  const { Text } = require("react-native");
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));

let mockReduceMotion = false;
jest.mock("../src/hooks/useReducedMotion", () => ({
  useReducedMotion: () => mockReduceMotion,
  useReducedMotionResolved: () => mockReduceMotion,
}));

const VITALITY = { skill_name: "Vitality", prestige_level: 0 };

async function open(props = {}) {
  const onConfirm = props.onConfirm ?? jest.fn(() => Promise.resolve({ ok: true }));
  const onClose   = jest.fn();
  await render(
    <PrestigeSheet
      skill={VITALITY} color="#4ade80" buttonColor="#4ade80" hasEverPrestiged={false}
      onClose={onClose} {...props} onConfirm={onConfirm}
    />,
  );
  return { onConfirm, onClose };
}

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

beforeEach(() => {
  mockReduceMotion = false;
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe("PrestigeSheet, what it says", () => {
  it("asks about the skill and says what resets", async () => {
    await open();

    expect(screen.getByText("Prestige Vitality?")).toBeTruthy();
    expect(screen.getByText(/^Vitality goes back to level 1\. Everything else stays/)).toBeTruthy();
  });

  it("is lean: no subtitle, no captions under the discs, no separate what-resets heading", async () => {
    await open();

    expect(screen.queryByText("Level 99. Ready")).toBeNull();
    expect(screen.queryByText("Level 99 now")).toBeNull();
    expect(screen.queryByText("Level 1 after")).toBeNull();
    expect(screen.queryByText("What resets")).toBeNull();
    expect(screen.getByText("What you get")).toBeTruthy();
  });

  it("shows the change from level 99 to level 1 and the numeral that will be earned", async () => {
    await open();

    expect(screen.getByText("Prestige I")).toBeTruthy();
    expect(screen.getByText("99")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
  });

  it("lists every perk of a first prestige, with the immunity naming the skill", async () => {
    await open();

    expect(screen.getByText("+10% Vitality XP")).toBeTruthy();
    expect(screen.getByText("Red Zone immunity")).toBeTruthy();
    expect(screen.getByText("Vitality only, 12 AM to 5 AM")).toBeTruthy();
    expect(screen.getByText("3,500 credits")).toBeTruthy();
    expect(screen.getByText("Second Ascent")).toBeTruthy();
  });

  it("says the bonus rises on a later prestige and leaves out the immunity", async () => {
    await open({ skill: { skill_name: "Learning", prestige_level: 1 }, hasEverPrestiged: true });

    expect(screen.getByText("Prestige II")).toBeTruthy();
    expect(screen.getByText("Your Learning bonus rises")).toBeTruthy();
    expect(screen.getByText("from +10% to +20%")).toBeTruthy();
    expect(screen.queryByText("Red Zone immunity")).toBeNull();
  });

  it("promises no Double XP", async () => {
    await open();

    expect(screen.queryByText(/Double/)).toBeNull();
  });

  it("reads each perk as one line for a screen reader", async () => {
    await open();

    expect(screen.getByLabelText("3,500 credits. paid with every prestige")).toBeTruthy();
  });

  it("tells a screen reader the change in digits", async () => {
    await open();

    expect(screen.getByLabelText("Level 99 now. Level 1 after. This will be prestige 1.")).toBeTruthy();
  });
});

describe("PrestigeSheet, holding to confirm", () => {
  it("does nothing on a quick tap, and the button says to hold a little longer, then goes back", async () => {
    const { onConfirm } = await open();
    const button = screen.getByTestId("prestige-hold-button");

    await fireEvent(button, "pressIn");
    await pass(200);
    await fireEvent(button, "pressOut");

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText("Hold a little longer")).toBeTruthy();

    await pass(1600);

    expect(screen.getByText("Hold to prestige")).toBeTruthy();
    expect(screen.getByTestId("prestige-hold-button").props.accessibilityLabel).toBe("Prestige Vitality");
  });

  it("confirms once the button has been held for the full time", async () => {
    const { onConfirm } = await open();

    await fireEvent(screen.getByTestId("prestige-hold-button"), "pressIn");
    await pass(HOLD_MS - 50);
    expect(onConfirm).not.toHaveBeenCalled();

    await pass(100);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("says keep holding while the button is held", async () => {
    await open();

    await fireEvent(screen.getByTestId("prestige-hold-button"), "pressIn");
    await pass(100);

    expect(screen.getByText("Keep holding")).toBeTruthy();
  });

  it("gives a light tap halfway through and a medium one at the end", async () => {
    await open();
    Haptics.impactAsync.mockClear();

    await fireEvent(screen.getByTestId("prestige-hold-button"), "pressIn");
    await pass(HOLD_MS / 2 + 10);
    expect(Haptics.impactAsync).toHaveBeenCalledWith("light");

    await pass(HOLD_MS);
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith("medium");
  });

  it("confirms at once for a screen reader's activate action", async () => {
    const { onConfirm } = await open();

    await act(async () => { screen.getByTestId("prestige-hold-button").props.onAccessibilityAction({ nativeEvent: { actionName: "activate" } }); });

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("tells a screen reader how to confirm", async () => {
    await open();

    expect(screen.getByTestId("prestige-hold-button").props.accessibilityHint).toBe("Press and hold, or double tap");
  });

  it("only confirms once, however long the finger stays down", async () => {
    const { onConfirm } = await open();

    await fireEvent(screen.getByTestId("prestige-hold-button"), "pressIn");
    await pass(HOLD_MS * 3);
    await fireEvent(screen.getByTestId("prestige-hold-button"), "pressOut");

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("PrestigeSheet, after confirming", () => {
  it("fades away and closes when the prestige went through", async () => {
    const { onClose } = await open();

    await fireEvent(screen.getByTestId("prestige-hold-button"), "pressIn");
    await pass(HOLD_MS + 50);
    await pass(400);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open and says so when it did not go through, ready to try again", async () => {
    const { onClose } = await open({ onConfirm: jest.fn(() => Promise.resolve({ ok: false, message: "That did not go through. Try again" })) });

    await fireEvent(screen.getByTestId("prestige-hold-button"), "pressIn");
    await pass(HOLD_MS + 50);

    expect(screen.getByText("That did not go through. Try again")).toBeTruthy();
    expect(screen.getByText("Hold to prestige")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes without an error when the server says it was already done", async () => {
    const { onClose } = await open({ onConfirm: jest.fn(() => Promise.resolve({ ok: false, close: true })) });

    await fireEvent(screen.getByTestId("prestige-hold-button"), "pressIn");
    await pass(HOLD_MS + 50);
    await pass(400);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/did not go through/)).toBeNull();
  });
});

describe("PrestigeSheet, Reduce Motion", () => {
  it("is on screen at once and closes without a fade", async () => {
    mockReduceMotion = true;
    const { onClose } = await open();

    await fireEvent.press(screen.getByLabelText("Not yet"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("PrestigeSheet, leaving", () => {
  it("closes from Not yet", async () => {
    const { onClose } = await open();

    await fireEvent.press(screen.getByLabelText("Not yet"));
    await pass(400);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes from a tap on the dimmed area", async () => {
    const { onClose } = await open();

    await fireEvent.press(screen.getByTestId("prestige-sheet-scrim", { includeHiddenElements: true }));
    await pass(400);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("uses no emoji and no em dash", async () => {
    await open();

    const everything = screen.toJSON();

    expect(JSON.stringify(everything)).not.toMatch(/[—\u{1F300}-\u{1FAFF}]/u);
  });
});
