import React from "react";
import { Animated, AccessibilityInfo } from "react-native";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react-native";
import NotificationToast from "../src/components/NotificationToast";

jest.mock("@expo/vector-icons", () => {
  const { Text } = require("react-native");
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});
let mockReduceMotion = false;
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotionResolved: () => mockReduceMotion }));

const toast = (id, type, extra = {}) => ({ id, type, message: `Message ${id}`, duration: 4000, ...extra });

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

describe("NotificationToast", () => {
  it("draws nothing with nothing to say", async () => {
    await render(<NotificationToast notifications={[]} />);

    expect(screen.toJSON()).toBeNull();
  });

  it.each([
    ["success", "icon:checkmark-circle-outline"],
    ["info", "icon:information-circle-outline"],
    ["error", "icon:alert-circle-outline"],
    ["streak_lost", "icon:flame-outline"],
  ])("gives %s its own shape", async (type, icon) => {
    await render(<NotificationToast notifications={[toast(1, type)]} />);

    expect(screen.getByText(icon, { includeHiddenElements: true })).toBeTruthy();
  });

  it("shows the detail and the amount beside the message", async () => {
    await render(<NotificationToast notifications={[toast(1, "success", { detail: "More about it", value: "+150 ⊛" })]} />);

    expect(screen.getByText("More about it")).toBeTruthy();
    expect(screen.getByText("+150 ⊛")).toBeTruthy();
  });

  it("is read out once, and an error says it is one", async () => {
    await render(<NotificationToast notifications={[toast(1, "error", { detail: "Try again" })]} />);

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Error. Message 1. Try again");
  });

  it("stays silent where it is told not to announce", async () => {
    await render(<NotificationToast announce={false} notifications={[toast(1, "info")]} />);

    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });

  it("is dismissed by a tap", async () => {
    const onDismiss = jest.fn();
    await render(<NotificationToast onDismiss={onDismiss} notifications={[toast(7, "info")]} />);

    await fireEvent.press(screen.getByLabelText("Dismiss notification: Message 7"));

    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it("starts no animation with Reduce Motion", async () => {
    mockReduceMotion = true;
    jest.spyOn(Animated, "timing");

    await render(<NotificationToast notifications={[toast(1, "info")]} />);
    await act(async () => { jest.advanceTimersByTime(5000); });

    expect(Animated.timing).not.toHaveBeenCalled();
  });

  it("starts its fade just before its time is up", async () => {
    jest.spyOn(Animated, "timing");
    await render(<NotificationToast notifications={[toast(1, "info")]} />);
    expect(Animated.timing).toHaveBeenCalledTimes(1);

    await act(async () => { jest.advanceTimersByTime(3900); });

    expect(Animated.timing).toHaveBeenCalledTimes(2);
  });
});
