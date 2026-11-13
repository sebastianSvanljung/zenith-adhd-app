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

function sliderElement(value, onChange) {
  return <DurationSlider stops={STOPS} value={value} onChange={onChange} color="#22d3ee" />;
}

async function renderMeasuredSlider(value, onChange) {
  const view = await render(sliderElement(value, onChange));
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
