import React from "react";
import { render, screen } from "@testing-library/react-native";
import NeuralClockScreen from "../src/screens/NeuralClockScreen";
import { clockRowAt } from "../src/constants/neural";

jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/components/ScreenHeader", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/TourArt", () => ({ DialArt: () => null }));

describe("clockRowAt", () => {
  it.each([[0, "Red Zone"], [4, "Red Zone"], [8, "Peak"], [10, "Peak"], [22, "Hyperfocus"], [23, "Hyperfocus"]])("puts %i:00 in %s", (hour, name) => {
    expect(clockRowAt(hour).name).toBe(name);
  });

  it.each([5, 7, 11, 21])("puts %i:00 in no window", (hour) => {
    expect(clockRowAt(hour)).toBeNull();
  });
});

describe("the Neural Clock screen", () => {
  afterEach(() => { jest.useRealTimers(); });

  it("says which window it is now", async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 7, 9, 30) });
    await render(<NeuralClockScreen navigation={{ goBack: jest.fn() }} />);

    expect(screen.getByText("Peak right now · 1.25x XP")).toBeTruthy();
  });
});
