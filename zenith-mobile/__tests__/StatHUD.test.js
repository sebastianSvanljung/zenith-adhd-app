import React from "react";
import { render, screen } from "@testing-library/react-native";
import StatHUD from "../src/components/StatHUD";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));

const USER = { level: 12, xp: 40, system_credits: 1240, streak: 9, role: "PRO" };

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
