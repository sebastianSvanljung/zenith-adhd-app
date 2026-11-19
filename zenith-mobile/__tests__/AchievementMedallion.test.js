import React from "react";
import { render, screen } from "@testing-library/react-native";
import AchievementMedallion from "../src/components/AchievementMedallion";

jest.mock("@expo/vector-icons", () => {
  const { Text } = require("react-native");
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

function medallion(props) {
  return (
    <AchievementMedallion
      achievementKey="sessions_10"
      category="Sessions"
      accentColor="#22d3ee"
      state="lit"
      {...props}
    />
  );
}

describe("AchievementMedallion", () => {
  it("shows the glyph that belongs to this particular award", async () => {
    await render(medallion({ achievementKey: "streak_30", category: "Streaks" }));

    expect(screen.getByText("icon:bonfire")).toBeTruthy();
  });

  it("falls back to the category glyph for an award it does not know", async () => {
    await render(medallion({ achievementKey: "streak_365", category: "Streaks" }));

    expect(screen.getByText("icon:flame")).toBeTruthy();
  });

  it("renders in every state without a rarity", async () => {
    for (const state of ["lit", "progress", "locked"]) {
      const view = await render(medallion({ state, rarity: null, progress: 0.4 }));
      expect(screen.getByText("icon:repeat")).toBeTruthy();
      await view.unmount();
    }
  });

  it("renders the most decorated rarity at any size", async () => {
    await render(medallion({ rarity: "Mythic", size: 104, glow: true }));

    expect(screen.getByText("icon:repeat")).toBeTruthy();
  });
});
