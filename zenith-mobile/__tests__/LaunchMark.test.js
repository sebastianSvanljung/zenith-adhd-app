import React from "react";
import { Animated } from "react-native";
import { render, screen } from "@testing-library/react-native";
import LaunchMark, { LAUNCH_MARK_HEIGHT } from "../src/components/LaunchMark";

function shiftOf(testID) {
  const styles = [screen.getByTestId(testID).props.style].flat(Infinity);
  return Object.assign({}, ...styles).transform[0].translateY;
}

async function shifts(level) {
  await render(<LaunchMark fill={new Animated.Value(level)} />);
  return { window: shiftOf("launch-fill-window"), copy: shiftOf("launch-fill-copy") };
}

describe("LaunchMark, filling from the bottom up", () => {
  it("shows no white when empty: the window sits a full height below the letter", async () => {
    expect((await shifts(0)).window).toBe(LAUNCH_MARK_HEIGHT);
  });

  it("is all white when full: nothing is shifted", async () => {
    const full = await shifts(1);

    expect(full.window).toBe(0);
    expect(full.copy).toBeCloseTo(0);
  });

  it("keeps the white letter still while the window rises, so only the level moves", async () => {
    const half = await shifts(0.5);

    expect(half.window).toBeCloseTo(LAUNCH_MARK_HEIGHT / 2);
    expect(half.window + half.copy).toBeCloseTo(0);
  });
});
