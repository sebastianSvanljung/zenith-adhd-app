jest.mock("../lib/db.js", () => ({ query: jest.fn() }));
jest.mock("../lib/clients.js", () => ({ webpush: { sendNotification: jest.fn() } }));

const pool = require("../lib/db.js");
const { webpush } = require("../lib/clients.js");
const { sendPushToUser, sendExpoPushToUser } = require("../lib/push.js");

beforeEach(() => {
  pool.query.mockReset();
  webpush.sendNotification.mockReset();
  global.fetch = jest.fn();
});

describe("sendPushToUser", () => {
  it("sends a web-push notification for each subscription on file", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ subscription: { endpoint: "https://push.example/a" } }],
    });
    webpush.sendNotification.mockResolvedValueOnce(undefined);

    await sendPushToUser(1, { title: "Hi" });

    expect(webpush.sendNotification).toHaveBeenCalledWith(
      { endpoint: "https://push.example/a" },
      JSON.stringify({ title: "Hi" }),
    );
  });

  it("deletes the subscription when the push service reports it's gone (410/404)", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ subscription: { endpoint: "https://push.example/dead" } }] })
      .mockResolvedValueOnce({});
    webpush.sendNotification.mockRejectedValueOnce({ statusCode: 410 });

    await sendPushToUser(1, { title: "Hi" });

    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM push_subscriptions"),
      ["https://push.example/dead"],
    );
  });

  it("does not delete the subscription for an unrelated error", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ subscription: { endpoint: "https://push.example/a" } }] });
    webpush.sendNotification.mockRejectedValueOnce({ statusCode: 500 });

    await sendPushToUser(1, { title: "Hi" });

    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the user has no subscriptions", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await expect(sendPushToUser(1, { title: "Hi" })).resolves.toBeUndefined();
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });
});

describe("sendExpoPushToUser", () => {
  it("does nothing when the user has no Expo push tokens", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await sendExpoPushToUser(1, { title: "Hi" });

    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("sends one Expo message per registered token", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ token: "ExponentPushToken[aaa]" }] });
    global.fetch.mockResolvedValueOnce({ json: async () => ({ data: [{ status: "ok" }] }) });

    await sendExpoPushToUser(1, { title: "Streak reset", body: "Come back tomorrow" });

    const [, requestOptions] = global.fetch.mock.calls[0];
    const sentMessages = JSON.parse(requestOptions.body);
    expect(sentMessages).toEqual([
      { to: "ExponentPushToken[aaa]", title: "Streak reset", body: "Come back tomorrow", sound: "notification-sound.wav", data: {} },
    ]);
  });

  it("rings the app's own notification sound, not the plain iOS tone", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ token: "ExponentPushToken[aaa]" }, { token: "ExponentPushToken[bbb]" }] });
    global.fetch.mockResolvedValueOnce({ json: async () => ({ data: [{ status: "ok" }, { status: "ok" }] }) });

    await sendExpoPushToUser(1, { title: "Hi" });

    const [, requestOptions] = global.fetch.mock.calls[0];
    const sounds = JSON.parse(requestOptions.body).map(message => message.sound);
    expect(sounds).toEqual(["notification-sound.wav", "notification-sound.wav"]);
  });

  it("deletes the token Expo reports as no longer registered, keeps the others", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ token: "good" }, { token: "stale" }] })
      .mockResolvedValueOnce({});
    global.fetch.mockResolvedValueOnce({
      json: async () => ({
        data: [{ status: "ok" }, { status: "error", details: { error: "DeviceNotRegistered" } }],
      }),
    });

    await sendExpoPushToUser(1, { title: "Hi" });

    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM expo_push_tokens"),
      ["stale"],
    );
  });
});
