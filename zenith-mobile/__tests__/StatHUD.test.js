import React from "react";
import { render, screen } from "@testing-library/react-native";
import StatHUD from "../src/components/StatHUD";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

const USER = { level: 12, xp: 40, system_credits: 1240, streak: 9, role: "PRO" };

describe("StatHUD, level and rank", () => {
  it("says the level, not a rank name", async () => {
    await render(<StatHUD user={USER} />);

    expect(screen.getByText("LEVEL 12")).toBeTruthy();
    expect(screen.getByText("LVL 13")).toBeTruthy();
    expect(screen.queryByText("LVL 12")).toBeNull();
  });

  it("names the last rank, with the level beside it", async () => {
    await render(<StatHUD user={{ ...USER, level: 100 }} />);

    expect(screen.getByText("TAMIRO")).toBeTruthy();
    expect(screen.getByText("LVL 100")).toBeTruthy();
  });
});

describe("StatHUD, streak and shield", () => {
  it("shows the shield as its own badge and says it is active", async () => {
    await render(<StatHUD user={{ ...USER, streak_shield: true }} />);

    expect(screen.getByTestId("shield-badge", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText("9 day streak, shield active")).toBeTruthy();
  });

  it("shows no badge without a shield", async () => {
    await render(<StatHUD user={USER} />);

    expect(screen.queryByTestId("shield-badge", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByLabelText("9 day streak")).toBeTruthy();
  });
});
