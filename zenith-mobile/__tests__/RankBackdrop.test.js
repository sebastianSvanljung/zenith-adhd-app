import React from "react";
import { render, screen } from "@testing-library/react-native";
import { RaysArt } from "../src/components/RankBackdrop";

jest.mock("react-native-svg", () => {
  const { View } = require("react-native");
  return { __esModule: true, default: ({ children }) => <View>{children}</View>, Line: () => <View testID="ray" /> };
});

async function rays(count, only) {
  await render(<RaysArt rays={{ count, opacity: 0.1 }} footprint={140} only={only} />);
  return screen.queryAllByTestId("ray").length;
}

describe("RaysArt", () => {
  it("draws every ray of a tier", async () => {
    expect(await rays(9)).toBe(9);
  });

  it("splits the 17-ray tier into the 9 it already had and the 8 it adds", async () => {
    expect(await rays(17, "old")).toBe(9);
  });

  it("draws the 8 new rays of the 17-ray tier on their own", async () => {
    expect(await rays(17, "new")).toBe(8);
  });

  it("splits the 33-ray tier into the 17 it already had and the 16 it adds", async () => {
    expect(await rays(33, "old")).toBe(17);
  });

  it("draws the 16 new rays of the 33-ray tier on their own", async () => {
    expect(await rays(33, "new")).toBe(16);
  });
});
