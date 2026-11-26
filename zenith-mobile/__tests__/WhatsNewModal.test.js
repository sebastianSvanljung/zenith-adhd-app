import React from "react";
import { Animated } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import WhatsNewModal from "../src/components/WhatsNewModal";

jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
let mockReduceMotion = true;
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => mockReduceMotion }));

const RELEASE = { version: "9.9.0", title: "Something new", points: [{ glyph: "reward", text: "First thing" }, { glyph: "nope", text: "Second thing" }] };

async function open(props = {}) {
  const handlers = { onClose: jest.fn(), onSeeAll: jest.fn() };
  await render(<WhatsNewModal visible release={RELEASE} {...handlers} {...props} />);
  return handlers;
}

beforeEach(() => { mockReduceMotion = true; });

describe("WhatsNewModal", () => {
  it("shows the title and every line, and no version number", async () => {
    await open();

    expect(screen.queryByText(/9\.9\.0/)).toBeNull();
    expect(screen.getByText("Something new")).toBeTruthy();
    expect(screen.getByText("First thing")).toBeTruthy();
    expect(screen.getByText("Second thing")).toBeTruthy();
  });

  it("closes from Got it, with no paging", async () => {
    const { onClose } = await open();

    await fireEvent.press(screen.getByLabelText("Got it"));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Next")).toBeNull();
  });

  it("opens Release Notes from See every change", async () => {
    const { onSeeAll } = await open();

    await fireEvent.press(screen.getByLabelText("See every change"));

    expect(onSeeAll).toHaveBeenCalledTimes(1);
  });

  it.each([[1, "1 earlier update is in Release Notes"], [3, "3 earlier updates are in Release Notes"]])("points to %i earlier ones without saying they were missed", async (missedCount, line) => {
    await open({ missedCount });

    expect(screen.getByText(line)).toBeTruthy();
    expect(screen.queryByText(/miss/i)).toBeNull();
  });

  it("says nothing about earlier updates when there are none", async () => {
    await open({ missedCount: 0 });

    expect(screen.queryByText(/earlier/)).toBeNull();
  });

  it("starts no animation with Reduce Motion", async () => {
    jest.spyOn(Animated, "timing");
    jest.spyOn(Animated, "spring");

    await open();

    expect(Animated.timing).not.toHaveBeenCalled();
    expect(Animated.spring).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it("draws nothing without a release", async () => {
    await open({ release: null });

    expect(screen.queryByText("Got it")).toBeNull();
  });
});
