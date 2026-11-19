import React from "react";
import { PanResponder } from "react-native";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import DurationSlider from "../src/components/DurationSlider";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

const STOPS = [
  { mins: 15, label: "15 Min" },
  { mins: 30, label: "30 Min" },
  { mins: 60, label: "1 Hr" },
];

// The slider keeps 26 of its width for the timer icon, so with a 326 wide track
// the three stops sit 150 apart, starting at x = 26 and ending at x = 326.
const TRACK_WIDTH = 326;
const X_OF_LAST_STOP = 326;

let panResponderConfig;

beforeEach(() => {
  panResponderConfig = undefined;
  const realCreate = PanResponder.create;
  jest.spyOn(PanResponder, "create").mockImplementation((config) => {
    if (!panResponderConfig) panResponderConfig = config;
    return realCreate(config);
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

function sliderElement(value, onChange, onDragStateChange) {
  return (
    <DurationSlider
      stops={STOPS}
      value={value}
      onChange={onChange}
      color="#22d3ee"
      onDragStateChange={onDragStateChange}
    />
  );
}

async function renderMeasuredSlider(value, onChange, onDragStateChange) {
  const view = await render(sliderElement(value, onChange, onDragStateChange));
  const track = screen.getByLabelText("Session duration");
  await fireEvent(track, "layout", { nativeEvent: { layout: { width: TRACK_WIDTH } } });
  return view;
}

async function startDragAt(locationX) {
  await act(async () => {
    panResponderConfig.onPanResponderGrant({ nativeEvent: { locationX } });
  });
}

async function liftFinger() {
  await act(async () => {
    panResponderConfig.onPanResponderRelease();
  });
}

async function systemTakesTheGesture() {
  await act(async () => {
    panResponderConfig.onPanResponderTerminate();
  });
}

describe("DurationSlider", () => {
  it("shows the previewed duration while dragging but only reports it once the drag ends", async () => {
    const onChange = jest.fn();
    await renderMeasuredSlider(15, onChange);

    await startDragAt(X_OF_LAST_STOP);

    expect(screen.getByText("1 Hr")).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reports the previewed duration when the finger lifts", async () => {
    const onChange = jest.fn();
    await renderMeasuredSlider(15, onChange);

    await startDragAt(X_OF_LAST_STOP);
    await liftFinger();

    expect(onChange).toHaveBeenCalledWith(60);
  });

  it("reports the previewed duration when the system takes the gesture instead of the finger lifting", async () => {
    const onChange = jest.fn();
    await renderMeasuredSlider(15, onChange);

    await startDragAt(X_OF_LAST_STOP);
    await systemTakesTheGesture();

    expect(onChange).toHaveBeenCalledWith(60);
  });

  it("still follows outside value changes after the system took a gesture", async () => {
    const onChange = jest.fn();
    const view = await renderMeasuredSlider(15, onChange);

    await startDragAt(X_OF_LAST_STOP);
    await systemTakesTheGesture();
    await view.rerender(sliderElement(30, onChange));

    expect(screen.getByText("30 Min")).toBeTruthy();
  });

  it("does not let a parent scroll view take the gesture mid-drag", async () => {
    await renderMeasuredSlider(15, jest.fn());

    expect(panResponderConfig.onPanResponderTerminationRequest()).toBe(false);
  });
});

// Refusing to hand the touch over only works on the JavaScript side. The page under
// the ruler also scrolls natively, and it starts as soon as a finger drifts up or
// down, which a fast left-right swipe always does a little. So the ruler reports
// when a drag starts and ends, and the screen locks its scrolling in between.
describe("DurationSlider, telling the screen when a drag is under way", () => {
  it("reports that a drag has started as soon as a finger lands, and not before", async () => {
    const onDragStateChange = jest.fn();
    await renderMeasuredSlider(15, jest.fn(), onDragStateChange);
    expect(onDragStateChange).not.toHaveBeenCalled();

    await startDragAt(X_OF_LAST_STOP);

    expect(onDragStateChange).toHaveBeenCalledTimes(1);
    expect(onDragStateChange).toHaveBeenCalledWith(true);
  });

  it("reports that the drag is over when the finger lifts", async () => {
    const onDragStateChange = jest.fn();
    await renderMeasuredSlider(15, jest.fn(), onDragStateChange);

    await startDragAt(X_OF_LAST_STOP);
    await liftFinger();

    expect(onDragStateChange.mock.calls).toEqual([[true], [false]]);
  });

  it("reports that the drag is over when the system takes the touch away too", async () => {
    const onDragStateChange = jest.fn();
    await renderMeasuredSlider(15, jest.fn(), onDragStateChange);

    await startDragAt(X_OF_LAST_STOP);
    await systemTakesTheGesture();

    expect(onDragStateChange.mock.calls).toEqual([[true], [false]]);
  });

  it("never leaves the screen locked if the ruler disappears in the middle of a drag", async () => {
    const onDragStateChange = jest.fn();
    const view = await renderMeasuredSlider(15, jest.fn(), onDragStateChange);
    await startDragAt(X_OF_LAST_STOP);

    await view.unmount();

    expect(onDragStateChange).toHaveBeenLastCalledWith(false);
  });

  it("does not report anything when the ruler unmounts and no finger was on it", async () => {
    const onDragStateChange = jest.fn();
    const view = await renderMeasuredSlider(15, jest.fn(), onDragStateChange);

    await view.unmount();

    expect(onDragStateChange).not.toHaveBeenCalled();
  });

  it("still works for a screen that does not pass the callback", async () => {
    const onChange = jest.fn();
    await renderMeasuredSlider(15, onChange);

    await startDragAt(X_OF_LAST_STOP);
    await liftFinger();

    expect(onChange).toHaveBeenCalledWith(60);
  });
});
