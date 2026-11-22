const pool = require("./db.js");
const { webpush } = require("./clients.js");

const NOTIFICATION_SOUND = "notification-sound.wav";

async function sendPushToUser(userId, payload) {
  const subs = await pool.query(
    "SELECT subscription FROM push_subscriptions WHERE user_id = $1",
    [userId],
  );
  const sends = subs.rows.map(async (row) => {
    try {
      await webpush.sendNotification(row.subscription, JSON.stringify(payload));
    } catch (err) {
      if (err.statusCode === 410 || err.statusCode === 404) {
        await pool.query(
          "DELETE FROM push_subscriptions WHERE subscription->>'endpoint' = $1",
          [row.subscription.endpoint],
        ).catch(() => {});
      }
    }
  });
  await Promise.allSettled(sends);
}

// Sends a push notification to all Expo push tokens registered for a user
async function sendExpoPushToUser(userId, payload) {
  const tokenRes = await pool.query(
    "SELECT token FROM expo_push_tokens WHERE user_id = $1",
    [userId],
  );
  if (!tokenRes.rows.length) return;

  const messages = tokenRes.rows.map((row) => ({
    to:    row.token,
    title: payload.title,
    body:  payload.body,
    sound: NOTIFICATION_SOUND,
    data:  payload.data ?? {},
  }));

  try {
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method:  "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body:    JSON.stringify(messages),
    });
    const result = await response.json();

    // Clean up invalid tokens
    const data = Array.isArray(result.data) ? result.data : [result.data];
    for (let index = 0; index < data.length; index++) {
      if (data[index]?.details?.error === "DeviceNotRegistered") {
        await pool.query(
          "DELETE FROM expo_push_tokens WHERE token = $1",
          [messages[index].to],
        ).catch(() => {});
      }
    }
  } catch (err) {
    console.error("Expo push error:", err.message);
  }
}

module.exports = { sendPushToUser, sendExpoPushToUser };
