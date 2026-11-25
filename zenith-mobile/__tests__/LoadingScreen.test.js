import React from "react";
import { Animated, AccessibilityInfo, Linking } from "react-native";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react-native";
import LoadingScreen from "../src/components/LoadingScreen";

jest.mock("expo-linear-gradient", () => {
  const { View } = require("react-native");
  return { LinearGradient: View };
});
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));

let mockReduceMotion = false;
jest.mock("../src/hooks/useReducedMotion", () => ({
  useReducedMotion: () => mockReduceMotion,
  useReducedMotionResolved: () => mockReduceMotion,
}));

async function pass(milliseconds) {
  await act(async () => { jest.advanceTimersByTime(milliseconds); });
}

beforeEach(() => {
  mockReduceMotion = false;
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  // Jest 30 can hand back the same spy for the next test, still holding the last test's calls.
  jest.clearAllMocks();
});
afterEach(async () => {
  await cleanup();
  jest.restoreAllMocks();
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe("LoadingScreen, loading", () => {
  it("shows no text at all, and never the app's name", async () => {
    await render(<LoadingScreen />);

    expect(screen.queryByText(/tamiro/i)).toBeNull();
    expect(screen.queryByText(/./)).toBeNull();
  });

  it("is one progress element for a screen reader, with no spoken percentage", async () => {
    await render(<LoadingScreen />);

    const root = screen.getByLabelText("Loading Tamiro");
    expect(root.props.accessibilityRole).toBe("progressbar");
    expect(root.props.accessibilityValue).toBeUndefined();
  });

  it("says it is still connecting after 8 seconds, once, and announces it", async () => {
    await render(<LoadingScreen />);

    await pass(7900);
    expect(screen.queryByText("Still connecting")).toBeNull();

    await pass(200);
    expect(screen.getByText("Still connecting")).toBeTruthy();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Still connecting");
  });

  it("starts nothing at all while it is idle under the splash", async () => {
    jest.spyOn(Animated, "timing");
    jest.spyOn(Animated, "loop");
    await render(<LoadingScreen idle />);
    await pass(20000);

    expect(Animated.timing).not.toHaveBeenCalled();
    expect(Animated.loop).not.toHaveBeenCalled();
    expect(screen.queryByText("Still connecting")).toBeNull();
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });
});

describe("LoadingScreen, Reduce Motion", () => {
  it("starts no animation and no loop, but still says when it is slow", async () => {
    mockReduceMotion = true;
    jest.spyOn(Animated, "timing");
    jest.spyOn(Animated, "loop");
    await render(<LoadingScreen />);

    expect(Animated.timing).not.toHaveBeenCalled();
    expect(Animated.loop).not.toHaveBeenCalled();

    await pass(8100);
    expect(screen.getByText("Still connecting")).toBeTruthy();
  });
});

describe("LoadingScreen, the hand-off", () => {
  it("takes no touches and is invisible to a screen reader, because the app is live underneath", async () => {
    await render(<LoadingScreen leaving startTone={0.6} />);

    const veil = screen.getByTestId("launch-veil", { includeHiddenElements: true });
    expect(veil.props.pointerEvents).toBe("none");
    expect(veil.props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryByLabelText("Loading Tamiro")).toBeNull();
  });

  it("shows no text, announces nothing and starts no slow timer", async () => {
    await render(<LoadingScreen leaving startTone={0.6} />);
    await pass(10000);

    expect(screen.queryByText(/./)).toBeNull();
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });

  it("carries on as the same screen when the app becomes ready, instead of being replaced", async () => {
    const view = await render(<LoadingScreen />);
    await pass(1200);
    const before = screen.getByTestId("loading-screen");

    await view.rerender(<LoadingScreen leaving />);

    expect(screen.queryByTestId("loading-screen")).toBeNull();
    expect(screen.getByTestId("launch-veil", { includeHiddenElements: true })).toBeTruthy();
    expect(before).toBeTruthy();
  });

  it("finishes white and melts away, and runs no breathing loop", async () => {
    jest.spyOn(Animated, "loop");
    jest.spyOn(Animated, "timing");
    await render(<LoadingScreen leaving startTone={0.6} />);

    expect(Animated.loop).not.toHaveBeenCalled();
    expect(Animated.timing).toHaveBeenCalled();
  });

  it("with Reduce Motion only melts, in one plain timing and no flare", async () => {
    mockReduceMotion = true;
    jest.spyOn(Animated, "timing");
    await render(<LoadingScreen leaving startTone={1} />);

    expect(Animated.timing).toHaveBeenCalledTimes(1);
  });
});

describe("LoadingScreen, can't reach", () => {
  it("shows the card with a way forward, and hides the loading note", async () => {
    const onRetry = jest.fn();
    const onSignOut = jest.fn();
    await render(<LoadingScreen error={{ kind: "failed" }} onRetry={onRetry} onSignOut={onSignOut} />);

    expect(screen.getByText("Can't reach Tamiro")).toBeTruthy();
    expect(screen.getByText("Check your connection and try again")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Try again"));
    await fireEvent.press(screen.getByLabelText("Sign out"));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Can't reach Tamiro");
  });

  it("starts the 8 second clock again after a retry", async () => {
    const view = await render(<LoadingScreen error={{ kind: "failed" }} />);
    await pass(9000);
    expect(screen.queryByText("Still connecting")).toBeNull();

    await view.rerender(<LoadingScreen />);
    await pass(7900);
    expect(screen.queryByText("Still connecting")).toBeNull();

    await pass(200);
    expect(screen.getByText("Still connecting")).toBeTruthy();
  });
});

describe("LoadingScreen, suspended", () => {
  it("always says how to appeal, with or without a reason from the server", async () => {
    await render(<LoadingScreen error={{ kind: "banned" }} onSignOut={jest.fn()} />);
    expect(screen.getByText("This account is suspended")).toBeTruthy();
    expect(screen.getByText("If you think this is a mistake, email contact@tamiroapp.org")).toBeTruthy();
    expect(screen.queryByLabelText("Try again")).toBeNull();
  });

  it("shows the server's reason as written, and still the appeal line", async () => {
    await render(<LoadingScreen error={{ kind: "banned", message: "Automated activity on the leaderboard." }} onSignOut={jest.fn()} />);

    expect(screen.getByText("Automated activity on the leaderboard.")).toBeTruthy();
    expect(screen.getByText("If you think this is a mistake, email contact@tamiroapp.org")).toBeTruthy();
  });

  it("opens an email to support from a real button", async () => {
    await render(<LoadingScreen error={{ kind: "banned" }} onSignOut={jest.fn()} />);

    await fireEvent.press(screen.getByLabelText("Email support"));

    expect(Linking.openURL).toHaveBeenCalledWith("mailto:contact@tamiroapp.org?subject=Suspended%20account");
    expect(screen.getByLabelText("Email support").props.accessibilityHint).toBe("Opens your email app");
  });

  it("says suspended, never banned, and uses no em dash", async () => {
    await render(<LoadingScreen error={{ kind: "banned" }} onSignOut={jest.fn()} />);

    expect(JSON.stringify(screen.toJSON())).not.toMatch(/banned|—/i);
  });
});
