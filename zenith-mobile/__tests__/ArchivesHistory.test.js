import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import ArchivesScreen from "../src/screens/ArchivesScreen";
import { fetchSummitHistory } from "../src/services/api";

let mockTier = 2;
let mockUserExtras = {};
const mockRefreshToken = () => Promise.resolve();

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-file-system", () => ({ File: jest.fn(), Paths: {} }));
jest.mock("expo-sharing", () => ({}));
jest.mock("../src/context/UserContext", () => ({
  useUser: () => ({ user: { id: 1, account_tier: mockTier, mastery: [], ...mockUserExtras }, refreshToken: mockRefreshToken, planPending: false }),
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/components/ScreenHeader", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));
// Stands in for the rating row: one button that saves "Locked in".
jest.mock("../src/components/ReflectionRow", () => {
  const { Text: Label } = require("react-native");
  return {
    __esModule: true,
    default: ({ onSaved }) => <Label onPress={() => onSaved({ rating: 1 })}>save-locked-in</Label>,
    REFLECTION_LEVELS: [{ rating: 1, label: "Locked in" }],
  };
});
jest.mock("../src/services/api", () => ({ fetchSummitHistory: jest.fn(), exportSessionsCsv: jest.fn() }));

// One session on each of the last `days` days.
function sessionsOverDays(days) {
  return Array.from({ length: days }, (_, index) => {
    const completed = new Date();
    completed.setDate(completed.getDate() - index);
    return { id: index + 1, title: `Session ${index + 1}`, minutes: 30, skill_name: "Learning", completed_at: completed.toISOString() };
  });
}

async function open(tier, days = 3, sessions = sessionsOverDays(days)) {
  mockTier = tier;
  fetchSummitHistory.mockResolvedValue({ data: sessions });
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  await render(<ArchivesScreen navigation={navigation} />);
  await act(async () => {});
  return navigation;
}

beforeEach(() => { mockUserExtras = {}; });

describe("History", () => {
  it.each([[0, "last 7 days"], [1, "last 90 days"], [2, "last 12 months"]])("tells tier %i it shows the %s", async (tier, label) => {
    await open(tier);

    expect(screen.getByText(label)).toBeTruthy();
  });

  it("sums the window in one line, with prestiges and lifetime XP beside it", async () => {
    mockUserExtras = { total_xp: 900, mastery: [{ skill_name: "Learning", prestige_level: 2 }] };
    await open(1, 3);

    expect(screen.getByText(/^3 sessions, /)).toBeTruthy();
    expect(screen.getByText("✦ 2 prestiges")).toBeTruthy();
    expect(screen.getByText("900 XP")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeTruthy();
  });

  it("shows a session's note, and swaps Rate for the feeling once rated", async () => {
    const [session] = sessionsOverDays(1);
    await open(1, 1, [{ ...session, reflection_note: "Phone stayed away" }]);

    expect(screen.getByText("“Phone stayed away”")).toBeTruthy();
    expect(screen.getByText("Rate")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Session 1, how it went" }));
    await fireEvent.press(screen.getByText("save-locked-in"));

    expect(screen.getByText("Locked in")).toBeTruthy();
    expect(screen.queryByText("Rate")).toBeNull();
  });

  it("offers export on PRO, and points a free user to PRO instead", async () => {
    const navigation = await open(0);

    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();
    await fireEvent.press(screen.getByText("PRO keeps 90 days and adds CSV export"));
    expect(navigation.navigate).toHaveBeenCalledWith("Plan", { plan: "PRO" });
  });

  it("says which window is empty, so an older history doesn't look deleted", async () => {
    await open(0, 0);

    expect(screen.getByText("Nothing in the last 7 days")).toBeTruthy();
  });

  it("asks the server for every session in the window", async () => {
    await open(2);

    expect(fetchSummitHistory).toHaveBeenCalledWith(5000);
  });

  it("draws thirty days at first, and older ones on request", async () => {
    await open(2, 45);

    expect(screen.getByText("Session 30")).toBeTruthy();
    expect(screen.queryByText("Session 31")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Show older sessions"));

    expect(screen.getByText("Session 45")).toBeTruthy();
    expect(screen.queryByLabelText("Show older sessions")).toBeNull();
  });

  it("says loading failed instead of claiming there are no sessions, and can try again", async () => {
    fetchSummitHistory.mockRejectedValueOnce(new Error("offline"));
    fetchSummitHistory.mockResolvedValue({ data: sessionsOverDays(1) });
    await render(<ArchivesScreen navigation={{ goBack: jest.fn() }} />);
    await act(async () => {});

    expect(screen.getByText("Couldn't load History")).toBeTruthy();
    expect(screen.queryByText(/^Nothing in the/)).toBeNull();

    await act(async () => { await fireEvent.press(screen.getByRole("button", { name: "Try again" })); });

    expect(screen.getByText("Session 1")).toBeTruthy();
    expect(screen.queryByText("Couldn't load History")).toBeNull();
  });
});
