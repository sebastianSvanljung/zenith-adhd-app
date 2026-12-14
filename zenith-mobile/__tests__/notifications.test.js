import * as Notifications from "expo-notifications";
import {
  scheduleSessionCompleteNotification, cancelSessionCompleteNotification, scheduleNotifications,
} from "../src/services/notifications";

jest.mock("expo-constants", () => ({ expoConfig: { extra: {} } }));
jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  scheduleNotificationAsync: jest.fn(() => Promise.resolve("notification-id")),
  cancelScheduledNotificationAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(() => Promise.resolve([])),
  SchedulableTriggerInputTypes: { DATE: "date", DAILY: "daily" },
}));

const lastScheduled = () => Notifications.scheduleNotificationAsync.mock.calls.at(-1)[0];

describe("notification texts on the phone", () => {
  beforeEach(() => jest.clearAllMocks());

  it("session complete says the reward is waiting and gives the real 30 minute window", async () => {
    await scheduleSessionCompleteNotification("task-1", "2026-11-20T12:00:00Z");

    expect(lastScheduled().content).toMatchObject({
      title: "Session complete",
      body:  "Your reward is waiting. Collect it within 30 minutes.",
    });
  });

  it("session complete fires at the session's deadline", async () => {
    await scheduleSessionCompleteNotification("task-1", "2026-11-20T12:00:00Z");

    expect(lastScheduled().trigger.date).toEqual(new Date("2026-11-20T12:00:00Z"));
  });

  it("the daily challenge reminder leads with the challenge, not the app name", async () => {
    await scheduleNotifications();

    expect(lastScheduled().content).toMatchObject({
      title: "Today's challenge",
      body:  "A new challenge is up. Finish it before midnight for bonus credits.",
    });
  });

  it("opening the app replaces old reminders but keeps a waiting session notification", async () => {
    Notifications.getAllScheduledNotificationsAsync.mockResolvedValueOnce([
      { identifier: "session-complete-task-1" },
      { identifier: "yesterdays-daily-reminder" },
    ]);

    await scheduleNotifications();

    expect(Notifications.cancelScheduledNotificationAsync.mock.calls).toEqual([["yesterdays-daily-reminder"]]);
  });

  it("can cancel a session notification booked before the app was restarted", async () => {
    await cancelSessionCompleteNotification("task-from-before");

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith("session-complete-task-from-before");
  });

  it("neither text uses emoji", async () => {
    await scheduleSessionCompleteNotification("task-1", "2026-11-20T12:00:00Z");
    await scheduleNotifications();

    for (const [{ content }] of Notifications.scheduleNotificationAsync.mock.calls) {
      expect(`${content.title} ${content.body}`).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
});
