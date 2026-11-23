import React from "react";
import { render, screen } from "@testing-library/react-native";
import DiscDecoration from "../src/components/DiscDecoration";

// The drawing is replaced by plain markers, so the test can count exactly what is drawn.
jest.mock("react-native-svg", () => {
  const { View } = require("react-native");
  return {
    __esModule: true,
    Line:   () => <View testID="line" />,
    Circle: () => <View testID="circle" />,
  };
});

const RANK_DECORATION = { innerRing: true, ticks: 24, halo: "white", rankGeometry: true, outerRim: "white", longTickEvery: 0, secondHalo: null };

async function drawn(decoration) {
  await render(<DiscDecoration size={140} decoration={decoration} />);
  return {
    lines:   screen.queryAllByTestId("line").length,
    circles: screen.queryAllByTestId("circle").length,
  };
}

describe("DiscDecoration, the still disc while a piece arrives", () => {
  it("draws every tick by default", async () => {
    expect((await drawn(RANK_DECORATION)).lines).toBe(24);
  });

  it("draws only the old ticks when the new ones are arriving", async () => {
    expect((await drawn({ ...RANK_DECORATION, ticksShown: "even" })).lines).toBe(12);
  });

  it("draws no ticks when all of them are arriving", async () => {
    expect((await drawn({ ...RANK_DECORATION, ticksShown: "none" })).lines).toBe(0);
  });

  it("draws the inner ring, the outer rim and the halo when nothing is arriving", async () => {
    expect((await drawn(RANK_DECORATION)).circles).toBe(3);
  });

  it("leaves out the halo when the halo is arriving", async () => {
    expect((await drawn({ ...RANK_DECORATION, halo: null })).circles).toBe(2);
  });

  it("leaves out the inner ring when the inner ring is arriving", async () => {
    expect((await drawn({ ...RANK_DECORATION, innerRing: false })).circles).toBe(2);
  });

  it("leaves out the outer rim when the outer rim is arriving", async () => {
    expect((await drawn({ ...RANK_DECORATION, outerRim: null })).circles).toBe(2);
  });

  it("draws an achievement medallion exactly as before", async () => {
    const result = await drawn({ innerRing: true, ticks: 12, halo: true });

    expect(result.lines).toBe(12);
    expect(result.circles).toBe(2);
  });
});
