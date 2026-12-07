import React from "react";
import { Animated, AccessibilityInfo } from "react-native";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import OnboardingModal, { STEPS, ONBOARDING_KEY } from "../src/components/OnboardingModal";
import { dialPoint } from "../src/components/TourArt";
import { markOnboardingComplete } from "../src/services/api";

jest.mock("@react-native-async-storage/async-storage", () => ({ setItem: jest.fn(() => Promise.resolve()) }));
jest.mock("expo-haptics", () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/context/UserContext", () => ({ useUser: () => ({ refreshToken: () => Promise.resolve() }) }));
jest.mock("../src/services/api", () => ({ markOnboardingComplete: jest.fn(() => Promise.resolve()) }));
let mockReduceMotion = false;
jest.mock("../src/hooks/useReducedMotion", () => ({
  useReducedMotion: () => mockReduceMotion,
  useReducedMotionResolved: () => mockReduceMotion,
}));

const navigation = { isReady: () => true, navigate: jest.fn() };
const onClose = jest.fn();

async function open() {
  await render(<OnboardingModal visible userId="user_one" navigation={navigation} onClose={onClose} />);
}
async function press(label) {
  await act(async () => { await fireEvent.press(screen.getByLabelText(label)); });
}

beforeEach(() => {
  mockReduceMotion = false;
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  jest.clearAllMocks();
});
afterEach(async () => {
  await cleanup();
  jest.restoreAllMocks();
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe("the tour", () => {
  it("is four steps, ending on the clock", () => {
    expect(STEPS.map(step => step.id)).toEqual(["welcome", "missions", "skills", "clock"]);
  });

  it("rings only the mission form: the skills step draws the skills on its own card", () => {
    expect(STEPS.filter(step => step.spotlight).map(step => step.id)).toEqual(["missions"]);
  });

  it("uses no em dash anywhere in its words", () => {
    expect(JSON.stringify(STEPS)).not.toMatch(/—/);
  });

  it("opens on the welcome with no big T, which belongs to the launch screen", async () => {
    await open();

    expect(screen.getByText("Welcome to Tamiro")).toBeTruthy();
    expect(screen.getByText("1 of 4")).toBeTruthy();
    expect(screen.queryByText("T")).toBeNull();
    expect(screen.queryByLabelText("Back")).toBeNull();
  });

  it("walks forward to the clock windows and back again", async () => {
    await open();

    await press("Show me around, step 1 of 4");
    expect(screen.getByText("Start a session")).toBeTruthy();
    await press("Next, step 2 of 4");
    await press("Next, step 3 of 4");

    expect(screen.getByText("Your day has a rhythm")).toBeTruthy();
    expect(screen.getByLabelText("8AM to 11AM, Peak, 1.25x XP")).toBeTruthy();

    await press("Back");
    expect(screen.getByText("Twelve skills to grow")).toBeTruthy();
  });

  it("remembers it is done and goes Home from the last button", async () => {
    await open();
    await press("Show me around, step 1 of 4");
    await press("Next, step 2 of 4");
    await press("Next, step 3 of 4");

    await press("Start my first session, step 4 of 4");

    expect(AsyncStorage.setItem).toHaveBeenCalledWith(ONBOARDING_KEY("user_one"), "1");
    expect(markOnboardingComplete).toHaveBeenCalled();
    expect(navigation.navigate).toHaveBeenLastCalledWith("Home");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("records the same when it is skipped", async () => {
    await open();

    await press("Skip tour");

    expect(AsyncStorage.setItem).toHaveBeenCalledWith(ONBOARDING_KEY("user_one"), "1");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("reads out each step as it arrives", async () => {
    await open();
    await press("Show me around, step 1 of 4");

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith("Start a session. Step 2 of 4");
  });

  it("starts no animation with Reduce Motion", async () => {
    mockReduceMotion = true;
    jest.spyOn(Animated, "timing");

    await open();
    await press("Show me around, step 1 of 4");

    expect(Animated.timing).not.toHaveBeenCalled();
  });

  it("draws nothing when it is not visible", async () => {
    await render(<OnboardingModal visible={false} userId="user_one" navigation={navigation} onClose={onClose} />);

    expect(screen.toJSON()).toBeNull();
  });
});

describe("the clock dial", () => {
  it("puts midnight at the top and 6 in the morning on the right", () => {
    const [midnightX, midnightY] = dialPoint(0, 10);
    const [sixX, sixY] = dialPoint(6, 10);

    expect(midnightX).toBeCloseTo(42);
    expect(midnightY).toBeCloseTo(32);
    expect(sixX).toBeCloseTo(52);
    expect(sixY).toBeCloseTo(42);
  });
});
