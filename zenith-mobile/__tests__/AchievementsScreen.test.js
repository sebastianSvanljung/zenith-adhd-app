import React from "react";
import { StyleSheet } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import AchievementsScreen from "../src/screens/AchievementsScreen";

const mockFetchAchievements = jest.fn();
const mockClearUnseen       = jest.fn();
const mockRefreshToken      = () => Promise.resolve();

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

jest.mock("../src/context/UserContext", () => ({
  useUser: () => ({ clearAchievementsUnseen: mockClearUnseen, refreshToken: mockRefreshToken }),
}));
jest.mock("../src/context/ThemeContext", () => ({
  useTheme: () => ({ accentColor: "#22d3ee" }),
}));
jest.mock("../src/services/api", () => ({
  fetchAchievements: () => mockFetchAchievements(),
}));

function award(key, overrides = {}) {
  return {
    key,
    title:       `Title ${key}`,
    description: `Did ${key}.`,
    category:    "Sessions",
    lootRarity:  "Uncommon",
    threshold:   10,
    progress:    0,
    unlocked_at: null,
    ...overrides,
  };
}

function serverSends(achievements) {
  mockFetchAchievements.mockResolvedValue({ data: { achievements } });
}

const navigation = { goBack: jest.fn() };

describe("AchievementsScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("is titled Achievements and shows no percentage, total or earned subtitle", async () => {
    serverSends([
      award("a", { unlocked_at: "2026-09-18T10:00:00Z" }),
      award("b", { unlocked_at: "2026-09-19T10:00:00Z" }),
      award("c"),
    ]);

    await render(<AchievementsScreen navigation={navigation} />);

    expect(await screen.findByText("Achievements")).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.queryByText(/ of /)).toBeNull();
    expect(screen.queryByText(/ earned$/)).toBeNull();
  });

  it("features the closest award with what is left, and names the next closest", async () => {
    serverSends([
      award("close", { title: "Closest", category: "Sessions", threshold: 10, progress: 8 }),
      award("second", { title: "Second", category: "Sessions", threshold: 10, progress: 5 }),
      award("third", { title: "Third", category: "Sessions", threshold: 10, progress: 2 }),
    ]);

    await render(<AchievementsScreen navigation={navigation} />);

    expect(await screen.findByText("Closest")).toBeTruthy();
    expect(screen.getByText("2 sessions to go")).toBeTruthy();
    expect(screen.getByText("Also close: Second · Third")).toBeTruthy();
  });

  it("points a brand new player at the smallest first step", async () => {
    serverSends([
      award("big", { title: "Big one", threshold: 500 }),
      award("first", { title: "First step", threshold: 1 }),
    ]);

    await render(<AchievementsScreen navigation={navigation} />);

    expect(await screen.findByText("First step")).toBeTruthy();
    expect(screen.getByText("1 session to go")).toBeTruthy();
  });

  it("shows earned awards as tiles, newest first, with rarity and date", async () => {
    serverSends([
      award("old", { title: "Old one", lootRarity: "Rare", unlocked_at: "2026-09-01T10:00:00Z" }),
      award("new", { title: "New one", lootRarity: null, unlocked_at: "2026-09-20T10:00:00Z" }),
    ]);

    await render(<AchievementsScreen navigation={navigation} />);

    await screen.findByText("New one");
    const titles = screen.getAllByText(/ one$/).map(node => node.props.children);
    expect(titles).toEqual(["New one", "Old one"]);
    expect(screen.getByText(/^Rare · /)).toBeTruthy();
  });

  it("lets a title wrap instead of cutting it off", async () => {
    serverSends([award("a", { title: "Circle Champion", unlocked_at: "2026-09-18T10:00:00Z" })]);

    await render(<AchievementsScreen navigation={navigation} />);

    const title = await screen.findByText("Circle Champion");
    expect(StyleSheet.flatten(title.props.style).height).toBeUndefined();
    expect(title.props.numberOfLines).toBeUndefined();
  });

  it("caps how far large text sizes can grow the tile text", async () => {
    serverSends([award("a", { title: "Circle Champion", unlocked_at: "2026-09-18T10:00:00Z" })]);

    await render(<AchievementsScreen navigation={navigation} />);

    const title = await screen.findByText("Circle Champion");
    expect(title.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.25);
  });

  it("keeps the rest locked until asked", async () => {
    serverSends([
      award("close", { progress: 8 }),
      award("far1", { title: "Far one", category: "Focus", threshold: 600 }),
      award("far2", { title: "Far two", category: "Skills", threshold: 25 }),
    ]);

    await render(<AchievementsScreen navigation={navigation} />);

    const strip = await screen.findByText("2 more to find");
    expect(screen.queryByText("Far one")).toBeNull();

    await fireEvent.press(strip);

    expect(screen.getByText("Far one")).toBeTruthy();
    expect(screen.getByText("Far two")).toBeTruthy();
    expect(screen.getByText("Focus · 0 / 600")).toBeTruthy();
  });

  it("offers a retry when the achievements cannot be loaded", async () => {
    mockFetchAchievements.mockRejectedValue(new Error("offline"));

    await render(<AchievementsScreen navigation={navigation} />);

    expect(await screen.findByText("Couldn't load achievements")).toBeTruthy();
  });
});
