import React from "react";
import { Animated, Text } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import FlipCard from "../src/components/FlipCard";

const mockReduceMotion = { value: false };

jest.mock("@expo/vector-icons", () => {
  const { Text: IconText } = require("react-native");
  return { Ionicons: ({ name }) => <IconText>{`icon:${name}`}</IconText> };
});
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => mockReduceMotion.value }));

function card() {
  return (
    <FlipCard
      accessibilityLabel="Locked In. Finish 50 focus sessions."
      front={<Text>front face</Text>}
      back={<Text>back face</Text>}
    />
  );
}

const cardElement = () => screen.getByLabelText("Locked In. Finish 50 focus sessions.");

describe("FlipCard", () => {
  let timing;

  beforeEach(() => {
    mockReduceMotion.value = false;
    jest.clearAllMocks();
    timing = jest.spyOn(Animated, "timing");
  });

  afterEach(() => timing.mockRestore());

  it("starts showing the front, as a collapsed button", async () => {
    await render(card());

    expect(cardElement().props.accessibilityState).toEqual({ expanded: false });
    expect(cardElement().props.accessibilityRole).toBe("button");
  });

  it("turns over on tap and back again on the next tap", async () => {
    await render(card());

    await fireEvent.press(cardElement());
    expect(cardElement().props.accessibilityState.expanded).toBe(true);

    await fireEvent.press(cardElement());
    expect(cardElement().props.accessibilityState.expanded).toBe(false);
  });

  it("animates the turn and gives a tick of haptics each time", async () => {
    await render(card());

    await fireEvent.press(cardElement());
    await fireEvent.press(cardElement());

    expect(timing).toHaveBeenCalledTimes(2);
    expect(timing.mock.calls[0][1]).toMatchObject({ toValue: 1, useNativeDriver: true });
    expect(timing.mock.calls[1][1]).toMatchObject({ toValue: 0, useNativeDriver: true });
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);
  });

  it("skips the animation under Reduce Motion but still swaps faces and ticks", async () => {
    mockReduceMotion.value = true;
    await render(card());

    await fireEvent.press(cardElement());

    expect(timing).not.toHaveBeenCalled();
    expect(cardElement().props.accessibilityState.expanded).toBe(true);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it("keeps both faces mounted so there is something to turn to", async () => {
    await render(card());

    expect(screen.getByText("front face")).toBeTruthy();
    expect(screen.getByText("back face")).toBeTruthy();
  });

  it("marks the front with an info icon and the back with a close icon", async () => {
    await render(card());

    expect(screen.getByText("icon:information-circle-outline")).toBeTruthy();
    expect(screen.getByText("icon:close-circle-outline")).toBeTruthy();
  });

  it("tells the owner each time the card is turned", async () => {
    const onFlip = jest.fn();
    await render(
      <FlipCard
        accessibilityLabel="Locked In. Finish 50 focus sessions."
        front={<Text>front face</Text>}
        back={<Text>back face</Text>}
        onFlip={onFlip}
      />,
    );

    await fireEvent.press(cardElement());
    await fireEvent.press(cardElement());

    expect(onFlip).toHaveBeenCalledTimes(2);
  });

  it("tells a screen reader what the card does without needing to see it turn", async () => {
    await render(card());

    expect(cardElement().props.accessibilityHint).toBe("Double tap to turn the card over");
  });
});
