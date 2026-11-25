import React from "react";
import { Animated, AppState, AccessibilityInfo } from "react-native";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react-native";
import PlanMoment, { PlanMomentView } from "../src/components/PlanMoment";
import { planCardContent } from "../src/utils/planCard";
import { SYSTEM_DIALOG_SETTLE_MS } from "../src/hooks/useAfterSystemDialog";

jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
let mockReduceMotion = false;
jest.mock("../src/hooks/useReducedMotion", () => ({
  useReducedMotion: () => mockReduceMotion,
  useReducedMotionResolved: () => mockReduceMotion,
}));
let mockUser = {};
jest.mock("../src/context/UserContext", () => ({ useUser: () => mockUser }));

let appStateListener;
async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}
async function appBecomes(state) {
  AppState.currentState = state;
  await act(async () => { appStateListener?.(state); });
}

beforeEach(() => {
  mockReduceMotion = false;
  appStateListener = undefined;
  AppState.currentState = "active";
  jest.useFakeTimers();
  jest.spyOn(AppState, "addEventListener").mockImplementation((event, listener) => {
    appStateListener = listener;
    return { remove: jest.fn() };
  });
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.clearAllMocks();
});
afterEach(async () => {
  await cleanup();
  jest.restoreAllMocks();
  jest.clearAllTimers();
  jest.useRealTimers();
});

const show = (moment, props = {}) => render(<PlanMomentView content={planCardContent(moment)} onDismiss={jest.fn()} {...props} />);

describe("the purchase card", () => {
  it("is readable in its first frame, before anything has moved", async () => {
    await show({ role: "PRO" });

    expect(screen.getByText("You're on PRO")).toBeTruthy();
    expect(screen.getByText("Export sessions as CSV")).toBeTruthy();
    expect(screen.getByLabelText("Start a session")).toBeTruthy();
  });

  it("reads each perk as one line, and announces the whole card once", async () => {
    await show({ role: "PRO" });

    expect(screen.getByLabelText("8 min of pause per session, up from 3")).toBeTruthy();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility.mock.calls[0][0]).toMatch(/^You're on PRO\./);
  });

  it("starts a session and dismisses from the main button", async () => {
    const onStart = jest.fn();
    const onDismiss = jest.fn();
    await show({ role: "PRO" }, { onStart, onDismiss });

    await fireEvent.press(screen.getByLabelText("Start a session"));
    await pass(400);

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("closes without starting anything", async () => {
    const onStart = jest.fn();
    const onDismiss = jest.fn();
    await show({ role: "PRO" }, { onStart, onDismiss });

    await fireEvent.press(screen.getByLabelText("Close"));
    await pass(400);

    expect(onStart).not.toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a restore", { role: "PRO", source: "restore" }, false],
    ["Reduce Motion", { role: "PRO" }, true],
  ])("starts no animation for %s", async (name, moment, reduce) => {
    mockReduceMotion = reduce;
    jest.spyOn(Animated, "timing");
    jest.spyOn(Animated, "spring");

    await show(moment);

    expect(Animated.timing).not.toHaveBeenCalled();
    expect(Animated.spring).not.toHaveBeenCalled();
  });
});

describe("taking turns with Apple's box", () => {
  const purchase = { id: 1, role: "PRO", fromRole: "FREE", source: "purchase" };
  const overlay = () => <PlanMoment sessionRunning={false} onStart={jest.fn()} />;

  it("shows nothing without a purchase", async () => {
    mockUser = { planMoment: null };
    await render(overlay());

    expect(screen.queryByTestId("plan-moment")).toBeNull();
  });

  it("waits for the app to be undisturbed before showing a purchase", async () => {
    mockUser = { planMoment: purchase, dismissPlanMoment: jest.fn() };
    await render(overlay());

    await pass(SYSTEM_DIALOG_SETTLE_MS - 50);
    expect(screen.queryByText("You're on PRO")).toBeNull();

    await pass(100);
    expect(screen.getByText("You're on PRO")).toBeTruthy();
  });

  it("stays away while Apple's box is up, and comes after it is closed", async () => {
    mockUser = { planMoment: purchase, dismissPlanMoment: jest.fn() };
    await render(overlay());

    await pass(200);
    await appBecomes("inactive");
    await pass(10000);
    expect(screen.queryByText("You're on PRO")).toBeNull();

    await appBecomes("active");
    await pass(SYSTEM_DIALOG_SETTLE_MS + 50);
    expect(screen.getByText("You're on PRO")).toBeTruthy();
  });

  it("shows a restore at once, since Apple has no box of its own then", async () => {
    mockUser = { planMoment: { ...purchase, source: "restore" }, dismissPlanMoment: jest.fn() };
    await render(overlay());

    expect(screen.getByText("PRO is on")).toBeTruthy();
  });
});
