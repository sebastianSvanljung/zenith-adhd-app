import React from "react";
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";
import StreakStrip from "../src/components/StreakStrip";
import DailyChallenge from "../src/components/DailyChallenge";
import SocialEntryCard from "../src/components/SocialEntryCard";
import ScheduledSessionCard from "../src/components/ScheduledSessionCard";
import ContractCard from "../src/components/ContractCard";
import MissionForm from "../src/components/MissionForm";
import { homeSurface } from "../src/utils/homeSurface";
import { popupCardColor } from "../src/utils/popupCardColor";

const ACCENT = "#7fd2cf";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(), impactAsync: jest.fn(), notificationAsync: jest.fn(),
  NotificationFeedbackType: {}, ImpactFeedbackStyle: {},
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () => ({ multiGet: jest.fn(() => new Promise(() => {})), multiSet: jest.fn() }));
jest.mock("@react-navigation/native", () => ({ useNavigation: () => ({ navigate: jest.fn() }), useFocusEffect: () => {} }));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#7fd2cf" }) }));
jest.mock("../src/context/UserContext", () => ({ useUser: () => ({ user: { account_tier: 0 }, refreshToken: () => new Promise(() => {}) }) }));
jest.mock("../src/context/SocialContext", () => ({
  useSocial: () => ({ card: { icon: "people", title: "Add a friend", subtitle: "Focus together", target: "Friends", dot: true } }),
}));
jest.mock("../src/context/ScheduledSessionContext", () => ({
  useScheduledSessions: () => ({
    dashboardSession: { id: 1, partnerUsername: "Sam", skillName: "Learning", taskTitle: "Read", durationMinutes: 30, rerollsLeft: 1, scheduledFor: new Date(Date.now() + 120000).toISOString() },
    nowMs: Date.now(), autoStartEnabled: true, hasActiveTask: false, skippedIds: [],
  }),
}));
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../src/services/api", () => ({}));
jest.mock("../src/components/SkillIcon", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/SkillPickerModal", () => ({ __esModule: true, default: () => null }));

// True when anything on screen is drawn with Home's shared see-through background.
function usesHomeSurface(node) {
  if (!node || typeof node === "string") return false;
  if (Array.isArray(node)) return node.some(usesHomeSurface);
  const style = StyleSheet.flatten(node.props?.style);
  return style?.backgroundColor === homeSurface(popupCardColor(ACCENT)) || usesHomeSurface(node.children);
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

const CARDS = [
  ["streak strip", <StreakStrip key="streak" last7Days={[{ day: "2026-11-27", completed: true }]} today="2026-11-27" />],
  ["daily challenge", <DailyChallenge key="challenge" today="2026-11-27" challengeIndex={0} rewardCredits={50} onClaim={() => {}} />],
  ["friends row", <SocialEntryCard key="social" />],
  ["Focus Together card", <ScheduledSessionCard key="scheduled" />],
  ["active task", <ContractCard key="contract" contract={{ id: 7, title: "Read", skill_name: "Learning", duration_minutes: 30 }} onAbort={() => {}} />],
  ["mission form", <MissionForm key="form" onStart={() => {}} accentColor={ACCENT} />],
];

describe("cards on Home", () => {
  it.each(CARDS)("draws the %s on the shared surface", async (name, card) => {
    await render(card);

    expect(usesHomeSurface(screen.toJSON())).toBe(true);
  });
});
