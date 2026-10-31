import React, { useState, useEffect } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  ActivityIndicator, ScrollView, SafeAreaView, Alert,
} from "react-native";
import * as Haptics from "expo-haptics";
import ScreenHeader from "../components/ScreenHeader";
import { useTasks } from "../context/TaskContext";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";
import { DURATIONS } from "../constants/skills";
import { formatClockTime, formatScheduledTime } from "../utils/formatSchedule";
import { fetchFriends, scheduleFocusSession } from "../services/api";

// Relative time presets rather than a native date/time picker — this feature
// is scoped to avoid any new native dependency, given how much of this
// project's build pain has come from exactly that class of problem. A
// precise calendar picker can be added later once that's less of a risk;
// these presets cover the realistic "let's focus together soon" cases.
// Takes "now" as an argument so the screen can rebuild the list as time passes
// — a chip built once at mount would say "In 15 min" long after that moment.
// Labels are kept short so they fit a three-column grid; the clock time shown
// under each one says the rest.
function buildTimeOptions(now) {
  const options = [
    { label: "In 15 min", date: new Date(now.getTime() + 15 * 60000) },
    { label: "In 30 min", date: new Date(now.getTime() + 30 * 60000) },
    { label: "In 1 hour", date: new Date(now.getTime() + 60 * 60000) },
    { label: "In 2 hours", date: new Date(now.getTime() + 120 * 60000) },
  ];

  const evening = new Date(now);
  evening.setHours(19, 0, 0, 0);
  if (evening > now) options.push({ label: "Evening", date: evening });

  const tomorrowMorning = new Date(now);
  tomorrowMorning.setDate(tomorrowMorning.getDate() + 1);
  tomorrowMorning.setHours(9, 0, 0, 0);
  options.push({ label: "Tomorrow", date: tomorrowMorning });

  return options;
}

const TIME_REFRESH_MS = 30000;

// Most people want "soon", so this is already selected. It is one of the four
// presets that always exist, so the default can never be missing from the list.
const DEFAULT_TIME_LABEL = "In 30 min";

// Returns the message for a known error code from the schedule endpoint, or
// null so the caller can fall back to a generic one.
function scheduleErrorMessage(errorCode) {
  const messages = {
    NOT_FRIENDS:               "You're no longer friends with this person.",
    INVITE_ALREADY_PENDING:    "You already have an open invite with this friend.",
    TOO_MANY_PENDING_INVITES:  "You have too many open invites — wait for some to be answered.",
  };
  return messages[errorCode] ?? null;
}

// Lays chips out in rows of equal-width columns, the same way MissionForm lays
// out its duration buttons. Free-wrapping chips end up in ragged rows (three on
// top, one long one alone at the bottom); a fixed grid keeps every row aligned.
// A short last row is padded with empty slots so its chips stay the same width
// instead of stretching to fill the row.
function ChipGrid({ items, columns, renderItem }) {
  const rows = [];
  for (let start = 0; start < items.length; start += columns) {
    rows.push(items.slice(start, start + columns));
  }

  return (
    <View style={styles.grid}>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.gridRow}>
          {row.map(renderItem)}
          {Array.from({ length: columns - row.length }, (unused, padIndex) => (
            <View key={`pad-${padIndex}`} style={styles.gridSlot} />
          ))}
        </View>
      ))}
    </View>
  );
}

function SectionLabel({ text, color }) {
  return <Text style={[styles.sectionLabel, { color, borderBottomColor: color + "38" }]}>{text}</Text>;
}

export default function ScheduleFocusSessionScreen({ navigation }) {
  const { addNotification } = useTasks();
  const { accentColor } = useTheme() || {};
  const { refreshToken } = useUser() || {};
  const activeAccentColor = accentColor || COLORS.accent;

  const [friends, setFriends]           = useState([]);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [selectedFriend, setSelectedFriend] = useState(null);
  const [duration, setDuration]         = useState(30);
  const [now, setNow]                   = useState(Date.now());
  const [selectedTimeLabel, setSelectedTimeLabel] = useState(DEFAULT_TIME_LABEL);
  const [submitting, setSubmitting]     = useState(false);

  useEffect(() => {
    refreshToken()
      .then(fetchFriends)
      .then(res => {
        const loadedFriends = res.data?.friends ?? [];
        setFriends(loadedFriends);
        // With only one friend there is nothing to choose, so don't ask.
        if (loadedFriends.length === 1) setSelectedFriend(loadedFriends[0]);
      })
      .catch(() => {})
      .finally(() => setLoadingFriends(false));
  }, [refreshToken]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), TIME_REFRESH_MS);
    return () => clearInterval(interval);
  }, []);

  // Rebuilt from the latest "now" on every tick, and the selection is kept as
  // a label and looked up here — so the date submitted is never older than
  // the last refresh, and a preset that has passed (like "Evening" at 8pm)
  // simply drops out instead of being sent to the server as a past time.
  const timeOptions  = buildTimeOptions(new Date(now));
  const selectedTime = timeOptions.find(option => option.label === selectedTimeLabel);

  const canSubmit = selectedFriend && selectedTime && !submitting;

  // Every choice ticks, so tapping a chip feels like it registered.
  const choose = (setter) => (value) => {
    Haptics.selectionAsync();
    setter(value);
  };
  const chooseFriend   = choose(setSelectedFriend);
  const chooseTime     = choose(setSelectedTimeLabel);
  const chooseDuration = choose(setDuration);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await refreshToken();
      await scheduleFocusSession({
        friendUserId:    selectedFriend.userId,
        scheduledAt:     selectedTime.date.toISOString(),
        durationMinutes: duration,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      addNotification({ type: "success", message: `Invite sent to ${selectedFriend.username}` });
      navigation.goBack();
    } catch (err) {
      const message = scheduleErrorMessage(err.response?.data?.error) ?? "Couldn't schedule that session — try again.";
      Alert.alert("Something went wrong", message);
    } finally {
      setSubmitting(false);
    }
  };

  // What is about to be sent, spelled out, so nothing is a surprise after the tap.
  const summary = selectedFriend && selectedTime
    ? `${selectedFriend.username} · ${formatScheduledTime(selectedTime.date)} · ${duration} min`
    : "Pick a friend to invite";

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Schedule Focus Session" onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.content}>
        <SectionLabel text="With" color={activeAccentColor} />
        {loadingFriends ? (
          <ActivityIndicator style={styles.spinner} color={activeAccentColor} />
        ) : friends.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>No friends yet</Text>
            <Text style={styles.emptyDetail}>Add a friend first to schedule a session together.</Text>
            <TouchableOpacity
              style={[styles.emptyAction, { borderColor: activeAccentColor }]}
              onPress={() => navigation.navigate("Friends")}
              accessibilityRole="button"
              accessibilityLabel="Go to Friends to add someone"
            >
              <Text style={[styles.emptyActionText, { color: activeAccentColor }]}>Add a friend</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ChipGrid
            items={friends}
            columns={2}
            renderItem={friend => {
              const active = selectedFriend?.userId === friend.userId;
              return (
                <TouchableOpacity
                  key={friend.userId}
                  style={[styles.chip, styles.friendChip, active && { borderColor: activeAccentColor, backgroundColor: activeAccentColor + "22" }]}
                  onPress={() => chooseFriend(friend)}
                  accessibilityRole="button"
                  accessibilityLabel={friend.username}
                  accessibilityState={{ selected: active }}
                >
                  <View style={[styles.initial, active && { backgroundColor: activeAccentColor + "33" }]}>
                    <Text style={[styles.initialText, active && { color: activeAccentColor }]}>
                      {friend.username.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <Text style={[styles.chipText, styles.friendName, active && { color: activeAccentColor }]} numberOfLines={1}>
                    {friend.username}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        )}

        <SectionLabel text="When" color={activeAccentColor} />
        <ChipGrid
          items={timeOptions}
          columns={3}
          renderItem={option => {
            const active = selectedTimeLabel === option.label;
            const clockTime = formatClockTime(option.date);
            return (
              <TouchableOpacity
                key={option.label}
                style={[styles.chip, active && { borderColor: activeAccentColor, backgroundColor: activeAccentColor + "22" }]}
                onPress={() => chooseTime(option.label)}
                accessibilityRole="button"
                accessibilityLabel={`${option.label}, ${clockTime}`}
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && { color: activeAccentColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.9}>
                  {option.label}
                </Text>
                <Text style={[styles.chipSubText, active && { color: activeAccentColor }]} numberOfLines={1}>{clockTime}</Text>
              </TouchableOpacity>
            );
          }}
        />

        <SectionLabel text="Duration" color={activeAccentColor} />
        <ChipGrid
          items={DURATIONS}
          columns={3}
          renderItem={dur => {
            const active = duration === dur.mins;
            return (
              <TouchableOpacity
                key={dur.mins}
                style={[styles.chip, active && { borderColor: activeAccentColor, backgroundColor: activeAccentColor + "22" }]}
                onPress={() => chooseDuration(dur.mins)}
                accessibilityRole="button"
                accessibilityLabel={`${dur.label} session`}
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, styles.durationText, active && { color: activeAccentColor }]}>{dur.label}</Text>
              </TouchableOpacity>
            );
          }}
        />
      </ScrollView>

      {/* Pinned, so the summary and the Send button never scroll out of reach. */}
      <View style={styles.footer}>
        <Text style={[styles.summary, canSubmit && styles.summaryReady]} numberOfLines={1}>{summary}</Text>
        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: activeAccentColor }, !canSubmit && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit}
          accessibilityRole="button"
          accessibilityLabel={selectedFriend ? `Send Focus Together invite to ${selectedFriend.username}` : "Choose a friend to send an invite"}
          accessibilityState={{ disabled: !canSubmit }}
        >
          {submitting
            ? <ActivityIndicator color="#030712" />
            : <Text style={[styles.submitText, !canSubmit && styles.submitTextDisabled]}>
                {selectedFriend ? `Send invite to ${selectedFriend.username}` : "Choose a friend"}
              </Text>
          }
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, paddingBottom: 24, gap: 12 },
  spinner: { marginVertical: 12 },

  // Same treatment as the section labels in MissionForm: centered, mono, with a thin underline.
  sectionLabel: {
    fontFamily:        FONTS.monoBold,
    fontSize:          11,
    fontWeight:        "900",
    letterSpacing:     3,
    textTransform:     "uppercase",
    textAlign:         "center",
    paddingBottom:     6,
    marginTop:         8,
    borderBottomWidth: 1,
  },

  grid:    { gap: 8 },
  gridRow: { flexDirection: "row", gap: 8 },
  gridSlot: { flex: 1 },

  chip: {
    flex:              1,
    minHeight:         52,
    paddingHorizontal: 8,
    paddingVertical:   10,
    borderRadius:      RADIUS.small,
    borderWidth:       1,
    borderColor:       SURFACE.cardBorder,
    backgroundColor:   SURFACE.inset,
    alignItems:        "center",
    justifyContent:    "center",
  },
  friendChip: {
    flexDirection: "row",
    gap:           8,
  },
  chipText: {
    color:      COLORS.textMuted,
    fontSize:   13,
    fontFamily: FONTS.semiBold,
    textAlign:  "center",
  },
  durationText: { fontFamily: FONTS.monoBold, fontSize: 12, letterSpacing: 1, textTransform: "uppercase" },
  friendName:   { flexShrink: 1 },
  chipSubText: {
    color:      COLORS.textMuted,
    fontSize:   11,
    fontFamily: FONTS.mono,
    marginTop:  2,
    textAlign:  "center",
  },

  initial: {
    width:           24,
    height:          24,
    borderRadius:    12,
    alignItems:      "center",
    justifyContent:  "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  initialText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.bold },

  emptyState: {
    backgroundColor: SURFACE.card,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.medium,
    padding:         16,
    gap:             4,
    alignItems:      "center",
  },
  emptyTitle:  { color: COLORS.text, fontSize: 14, fontFamily: FONTS.bold },
  emptyDetail: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, textAlign: "center" },
  emptyAction: {
    marginTop:         10,
    borderWidth:       1,
    borderRadius:      RADIUS.small,
    paddingHorizontal: 16,
    paddingVertical:   8,
  },
  emptyActionText: { fontSize: 12, fontFamily: FONTS.bold },

  footer: {
    padding:         SPACING.screenPadding,
    paddingTop:      12,
    gap:             10,
    borderTopWidth:  1,
    borderTopColor:  SURFACE.divider,
    backgroundColor: SURFACE.header,
  },
  summary:      { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.mono, textAlign: "center" },
  summaryReady: { color: COLORS.text },

  submitBtn: {
    borderRadius:    RADIUS.medium,
    paddingVertical: 16,
    alignItems:      "center",
  },
  submitBtnDisabled: {
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  submitText: {
    color:         "#030712",
    fontSize:      14,
    fontFamily:    FONTS.black,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  submitTextDisabled: { color: COLORS.textMuted },
});
