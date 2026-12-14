import React, { useEffect } from "react";
import { View, Text, ScrollView, StyleSheet, SafeAreaView } from "react-native";
import Constants from "expo-constants";
import ScreenHeader from "../components/ScreenHeader";
import { useUser } from "../context/UserContext";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";
import { compareVersions } from "../constants/whatsNew";

const TAG_COLORS = {
  NEW:     COLORS.accent,
  FIX:     COLORS.green,
  CHANGE:  COLORS.gold,
  REMOVED: COLORS.red,
};

// Newest first. An entry for a version newer than the installed app is a draft:
// it is kept here so the next release's notes get written as the work happens.
// Development builds show drafts (labelled); release builds hide them until
// app.json is bumped to that version.
const CHANGELOG = [
  {
    version: "1.9.0",
    title:   "Deep Focus Mode",
    entries: [
      { tag: "NEW", text: "Deep Focus Mode closes the apps you choose while you focus" },
      { tag: "NEW", text: "Turn it off any time during a session, with no penalty" },
      { tag: "NEW", text: "Free for everyone" },
      { tag: "CHANGE", text: "Ranks are now numbered and the Dashboard header shows your level. Tamiro stays as the last rank" },
    ],
  },
  {
    version: "1.8.0",
    title:   "The UI-Polish Continues!",
    entries: [
      { tag: "NEW", text: "Aurora, a new default theme taken from the app icon: a soft teal on an indigo sky, with aurora bands at night" },
      { tag: "NEW", text: "A new launch screen, where the T fills with white while the app loads" },
      { tag: "NEW", text: "Our own icons for all twelve skills, and a Choose a skill grid that shows each one in its colour" },
      { tag: "NEW", text: "Twelve ranks, each with its own level-up animation" },
      { tag: "NEW", text: "A new card for a skill that reaches level 99, with a way to Prestige it right there" },
      { tag: "NEW", text: "Restore purchases in Settings, and a card that shows everything your plan turned on" },
      { tag: "NEW", text: "Awards turn over to show how to earn them" },
      { tag: "CHANGE", text: "Redesigned streak milestones, notifications, the first-run tour and the What's New card" },
      { tag: "CHANGE", text: "New skill cards, each in its skill's own colour with a larger icon, and Prestige now asks you to hold to confirm" },
      { tag: "CHANGE", text: "A rebuilt Prestige celebration, which now shows the achievement you earn" },
      { tag: "CHANGE", text: "A redesigned Live Activity in your skill's colour, with a clear finished screen, and a larger Lock Screen icon" },
      { tag: "CHANGE", text: "Every card on Home now shares one see-through surface, with easier to read text and a bigger Streak Shield badge" },
      { tag: "CHANGE", text: "History and CSV export now cover 90 days on PRO and 1 year on ELITE. Insights covers 30 days on PRO and 90 days on ELITE" },
      { tag: "CHANGE", text: "Prestige no longer gives 24 hours of Double XP. Each Prestige still adds a lasting 10% XP bonus to that skill" },
      { tag: "CHANGE", text: "Streak milestones pay credits only, without the extra loot drop" },
      { tag: "CHANGE", text: "Awards are now recognition only, with new names" },
      { tag: "CHANGE", text: "New sounds for loot, Prestige and notifications, and rewritten notification texts" },
      { tag: "FIX", text: "A plan you buy now shows at once, and a purchase waiting for approval no longer reads as failed" },
      { tag: "FIX", text: "A single failed card charge no longer ends your plan before it expires" },
      { tag: "FIX", text: "A streak milestone is no longer lost when it arrives together with a level up" },
      { tag: "FIX", text: "Dragging the duration ruler no longer scrolls the page" },
      { tag: "FIX", text: "The Full Spectrum award can now be earned" },
      {tag : "FIX", text: "We also noticed that the duration slider responded in a odd way, and is now fixed!"},

    ],
  },
  {
    version: "1.7.0",
    title:   "Finishing a session just got way more fun!",
    entries: [
      { tag: "NEW",    text: "A rebuilt sign in and sign up: one card, an emailed code, and clear messages when something's off. A wrong code shakes and says Try again" },
      { tag: "NEW",    text: "A rebuilt reward screen: a waiting ring in your skill's colour, an XP count-up, one ledger of everything you earned, and a Skip button" },
      { tag: "NEW",    text: "New 10, 20 and 45 minute sessions, and a tap-and-drag ruler to pick the length" },
      { tag: "NEW",    text: "Preview any theme in the Shop before you buy it, with a separate Buy button" },
      { tag: "CHANGE", text: "Real sounds for loot drops and notifications, and haptics across Settings and More" },
      { tag: "CHANGE", text: "Daily Challenge rewards now scale with how hard the challenge is" },
      { tag: "CHANGE", text: "The Dashboard hint is shorter and friendlier, and skill descriptions are rewritten as real explanations" },
      { tag: "CHANGE", text: "Easier to read on every theme, in the Shop and More" },
      { tag: "CHANGE", text: "The streak notification now just shows your day count; the +50 credits show in the reward ledger" },
      { tag: "FIX",    text: "The duration ruler no longer gets stuck when a drag is interrupted" },
      { tag: "FIX",    text: "The last letter of the loading wordmark is no longer clipped" },
      { tag: "FIX",    text: "New skills and freshly prestiged ones start with the right XP bar" },
    ],
  },
  {
    version: "1.6.1",
    title:   "Prestige & Polish",
    entries: [
      { tag: "CHANGE", text: "Prestige now actually congratulates you — a real line instead of just the bare numeral on its own" },
      { tag: "CHANGE", text: "Renamed REDZONE to Red Zone everywhere it shows up, in the app and in notifications" },
      { tag: "CHANGE", text: "Settings' subscription section simplified — Manage Subscription now covers both managing and restoring access" },
      { tag: "FIX",    text: "Fixed level-up and a streak notification sometimes popping up on top of each other at the end of a session" },
      { tag: "FIX",    text: "Fixed the Second Ascent achievement (and any other Prestige-gated one) not unlocking until an unrelated session completed afterward" },
      { tag: "REMOVED", text: "Removed Focus Together and the Weekly Leaderboard for now — with so few people on the app yet, pairing or ranking you against strangers didn't mean anything" },
      { tag: "NEW",    text: "Free tier can now save 1 task template (previously none)" },
      { tag: "CHANGE", text: "Simplified the active-task limit to 1 for every tier — it never worked differently in practice, since the app only ever let you run one at a time" },
    ],
  },
  {
    version: "1.6.0",
    title:   "Tamiro",
    entries: [
      { tag: "CHANGE", text: "New name and look: Zenith is now Tamiro, with a new icon and a cooler-toned sky" },
      { tag: "NEW",    text: "Invite a friend straight from the app — share your invite link from the More screen" },
      { tag: "CHANGE", text: "Your XP bar and skill cards on Home now fill with a smooth animation instead of snapping to place" },
      { tag: "CHANGE", text: "Losing a streak now gets its own message instead of the generic error toast" },
      { tag: "FIX",    text: "Fixed the Streak Shield silently breaking for ELITE after its first use instead of replenishing" },
      { tag: "FIX",    text: "Fixed the Streak Shield only ever being earnable once per account — every tier can now re-earn it at every 30-day streak" },
    ],
  },
  {
    version: "1.5.0",
    title:   "Session Reflection & Home Refresh",
    entries: [
      { tag: "NEW",    text: "Rate how a session went right on the reward screen — Locked in, Okay, or Distracted — with an optional note only you ever see" },
      { tag: "NEW",    text: "Insights (PRO+) starts spotting patterns in how your sessions feel once you've rated 10 of them" },
      { tag: "NEW",    text: "A loot drop now opens as a gift box in its rarity's color, with the rarity's own shape riding along on it" },
      { tag: "CHANGE", text: "Achievements redesigned: the ones closest to unlocking lead the screen, earned ones sit in their own shelf, and the rest fold into one list" },
      { tag: "CHANGE", text: "Shop redesigned: themes now show a live preview of their actual sky and sit above consumables" },
      { tag: "CHANGE", text: "Skill cards on Home take each skill's own color, and your profile card shows how close you are to your next level" },
      { tag: "CHANGE", text: "History, Insights, Settings, More, and the session and reward screens all got a visual pass for consistency and readability" },
      { tag: "CHANGE", text: "The reward screen and your Home skill preview now show what a session actually pays, live, not an estimate" },
      { tag: "FIX",    text: "Fixed pausing a session inflating its reward — the payout is now the same whether you pause or not, on every plan" },
      { tag: "FIX",    text: "Fixed the daily challenge, your 7-day strip, and Insights using server time instead of your own — your day now starts at your own midnight" },
      { tag: "FIX",    text: "Fixed shared images — loot drops, level-ups, prestige, leaderboard wins — coming out on a blank white background" },
    ],
  },
  {
    version: "1.4.0",
    title:   "Scheduled Focus Together",
    entries: [
      { tag: "NEW",    text: "Schedule a Focus Together session with a friend. Pick a time and a length, they accept or decline, and you both get a reminder 5 minutes before it starts" },
      { tag: "NEW",    text: "A card on your Dashboard counts down to the start. You and your friend get the same random skill and task, with 3 re-rolls" },
      { tag: "NEW",    text: "If the app is open at the start time your session begins on its own, otherwise tap Begin. The card shows whether your friend has started too, and after 10 minutes without them it just says so" },
      { tag: "NEW",    text: "In the last 5 minutes before a scheduled session you can't begin one of your own, so nobody is left waiting" },
      { tag: "NEW",    text: "A new session-complete screen: XP counts up, your skill's bar fills (with a level-up moment), and any loot drop is revealed on the same screen" },
      { tag: "CHANGE", text: "Loot drops start as a sealed emblem and flip to the real rarity — the rarer the drop, the longer the wait. Rarity now has a big vector emblem instead of a small symbol" },
      { tag: "CHANGE", text: "Your timezone, which sets your Neural Clock windows, now only updates once every 24 hours, so a session can't be moved into a better window by changing it" },
      { tag: "CHANGE", text: "The Neural Clock multiplier is locked in when a session starts, so what you see at the beginning is what your skill XP gets, even if the session runs into another window" },
      { tag: "CHANGE", text: "Your running session now sits at the top of the Dashboard, above the daily challenge and streak" },
      { tag: "CHANGE", text: "What's New now shows every release you missed, not only the latest" },
      { tag: "CHANGE", text: "Friend requests are limited to 50 pending at a time" },
      { tag: "FIX",    text: "Fixed onboarding replaying after a reinstall or on a new device" },
      { tag: "FIX",    text: "Adding a friend now tells you why it didn't work: already friends, your own code, a request already sent, or too many pending requests" },
      { tag: "FIX",    text: "Streak Shield and Streak Rescue now have proper matching icons, next to your streak and in the Shop" },
    ],
  },
  {
    version: "1.3.0",
    title:   "Focus Together & Insights",
    entries: [
      { tag: "NEW",    text: "Focus Together — see when a friend is currently focusing; PRO+ adds which skill and how long they've been at it" },
      { tag: "NEW",    text: "Insights (PRO+) — your best focus hour, top skill this month, and a 90-day activity heatmap" },
      { tag: "NEW",    text: "ELITE gets a full ranked breakdown of every skill you've focused on this month in Insights, not just your top one" },
      { tag: "NEW",    text: "ELITE's Insights heatmap now covers a full year instead of 90 days, plus a week-over-week focus trend" },
      { tag: "NEW",    text: "Focus-time milestones — earn Credits and guaranteed loot at 15, 50, and 100 lifetime hours focused, with your progress visible in Insights" },
      { tag: "NEW",    text: "Add friends with a shareable invite code instead of having to know their exact username" },
      { tag: "FIX",    text: "Fixed pausing a session leaving you showing as still focusing to friends" },
      { tag: "FIX",    text: "Fixed Insights' best hour using server time instead of your own" },
      { tag: "FIX",    text: "Fixed the Live Activity freezing on a stale icon once a session's timer hit zero — it now shows a real progress bar and a clear \"Session Completed!\" state" },
      { tag: "FIX",    text: "Fixed the Live Activity continuing to count down after pausing a session in the app — it now disappears while paused and comes back once you resume" },
      { tag: "FIX",    text: "Fixed the Live Activity showing the same icon for every skill instead of one matching what you're actually training, and made its timer bigger and easier to read" },
      { tag: "REMOVED", text: "Removed the Streak widget for now! Broke and needs to be rebuilt properly rather than shipped half-working" },
      { tag: "FIX",    text: "Fixed the launch screen showing a placeholder icon instead of the actual Zenith logo" },
      { tag: "FIX",    text: "Fixed Shop, Insights, Achievements, and History occasionally getting stuck loading forever after a network hiccup, forcing a restart to fix" },
      { tag: "CHANGE", text: "Loot drop celebrations — consistent rarity colors matching Achievements, a sound for every rarity, and flying coin particles" },
      { tag: "CHANGE", text: "History trimmed down to remove stats now covered by Insights" },
      { tag: "CHANGE", text: "Reorganized the More screen into clearer sections" },
      { tag: "CHANGE", text: "Adjusted how fast your overall Rank climbs relative to your individual skill levels, so it stays more in line with them" },
      { tag: "CHANGE", text: "Skill icons now show up when choosing a skill for a session, not just on your skill cards" },
      { tag: "CHANGE", text: "Every sky theme now looks properly alive across the full day, instead of some looking flat compared to the free default" },
      { tag: "REMOVED", text: "Removed the animated clouds from the sky background — they read more like a rendering glitch than actual clouds" },
    ],
  },
  {
    version: "1.2.0",
    title:   "Leaderboard, Pause, and Fixes",
    entries: [
      { tag: "NEW",    text: "Weekly Leaderboard — compete with friends, family, or partners for the most active days this week and earn Credits for topping your circle" },
      { tag: "NEW",    text: "Pause a session mid-way and pick up right where you left off, within a time limit based on your tier" },
      { tag: "NEW",    text: "Get notified the moment a session finishes, so you never miss collecting your reward" },
      { tag: "NEW",    text: "The Streak widget can now be added to your Lock Screen, not just your Home Screen" },
      { tag: "NEW",    text: "Skill icons now match what they actually represent, instead of abstract shapes you had to memorize" },
      { tag: "NEW",    text: "4 new achievements for topping your friend circle's weekly leaderboard" },
      { tag: "FIX",    text: "Fixed themes sometimes carrying over when switching accounts on a shared device" },
      { tag: "FIX",    text: "Fixed onboarding sometimes rendering incorrectly on first launch" },
      { tag: "FIX",    text: "Fixed an issue where overlapping sessions could award extra credit" },
      { tag: "FIX",    text: "Fixed accepting a mutual friend request creating a duplicate entry" },
      { tag: "FIX",    text: "Fixed starting a session requiring you to remember which category your skill was hidden under to select it" },
      { tag: "FIX",    text: "Fixed the Save as Template button showing for Free tier, which can't use templates, and being hard to read for everyone else" },
      { tag: "FIX",    text: "Fixed Streak Rescue showing the wrong price in the shop" },
      { tag: "CHANGE", text: "New app icon and logo! The old one had an extremely similar design as Google Gemini! Same design but different colors!" },
      { tag: "CHANGE", text: "Achievement medals now use proper icons instead of a star rating" },
      { tag: "REMOVED", text: "Removed Extra Loot Pull from the shop — it was a disguised gamble, not a fair deal" },
      { tag: "CHANGE", text: "Updated our Privacy Policy to cover what friends can see about you on the Weekly Leaderboard" },
    ],
  },
  {
    version: "1.1.0",
    title:   "Prestige, Rebuilt",
    entries: [
      { tag: "NEW",    text: "Prestige is now available on every tier — resetting a maxed skill also unlocks permanent Red Zone immunity for it, no subscription required" },
      { tag: "NEW",    text: "Share your Prestige moments straight from the celebration screen" },
      { tag: "NEW",    text: "Last 7 Days — a quick strip on the Dashboard showing which days you completed a session" },
      { tag: "FIX",    text: "Fixed session-complete UI pipeline to feel way smoother!" },
      { tag: "FIX",    text: "Fixed streak counting being inaccurate for some timezones." },
      { tag: "FIX",    text: "The Loot Drop UI has been improved for smoother visibility and accessibility." },
      { tag: "CHANGE", text: "Refreshed overall rank names!" },
      { tag: "CHANGE", text: "The skill Execution got renamed to Momentum." },
    ],
  },
  {
    version: "1.0.0",
    title:   "Initial Release",
    entries: [
      { tag: "NEW", text: "Session-based XP and credit economy" },
      { tag: "NEW", text: "12 skills with prestige system" },
      { tag: "NEW", text: "Loot drop system with rarity tiers" },
      { tag: "NEW", text: "Achievements — 26 to unlock across sessions, streaks, skills and collection" },
      { tag: "NEW", text: "iOS Widgets — Countdown and Streak, on your Home Screen or Lock Screen" },
      { tag: "NEW", text: "Neural Clock — time-based reward multipliers" },
      { tag: "NEW", text: "Daily challenge with credit reward" },
      { tag: "NEW", text: "Solar backdrop — live sky based on time of day" },
      { tag: "NEW", text: "Themes and consumables in the shop" },
      { tag: "NEW", text: "History — session history and skill XP breakdown" },
      { tag: "NEW", text: "Halfway check-in — a quick nudge at the midpoint of longer sessions, capped so it never gets spammy" },
      { tag: "NEW", text: "Reduce Motion support for anyone who prefers less animation" },
    ],
  },
];

export default function ReleaseNotesScreen({ navigation }) {
  const { clearReleaseNotesUnseen } = useUser() || {};
  const appVersion = Constants.expoConfig?.version;
  const isDraft = (release) => Boolean(appVersion) && compareVersions(release.version, appVersion) > 0;
  const releases = __DEV__ ? CHANGELOG : CHANGELOG.filter(release => !isDraft(release));

  useEffect(() => { clearReleaseNotesUnseen?.(); }, [clearReleaseNotesUnseen]);

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Release Notes" onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.content}>
        {releases.map((entry, i) => (
          <View key={i} style={styles.block}>
            <View style={styles.versionRow}>
              <Text style={styles.version}>v{entry.version}</Text>
              {isDraft(entry) && <Text style={styles.draftTag}>DRAFT</Text>}
              {entry.date && <Text style={styles.date}>{entry.date}</Text>}
            </View>
            <Text style={styles.entryTitle}>{entry.title}</Text>
            {entry.description && (
              <Text style={styles.description}>{entry.description}</Text>
            )}
            {entry.entries.map((entryLine, lineIndex) => {
              // The tag is a colored label at the start of the line, not a column of its
              // own, so the sentence gets the card's full width. Text can't have padding
              // inside a line, so the non-breaking spaces around the word stand in for it.
              const tagColor = TAG_COLORS[entryLine.tag];
              return (
                <Text key={lineIndex} style={styles.entryText}>
                  <Text style={[styles.tag, { color: tagColor || COLORS.textMuted }, tagColor && { backgroundColor: tagColor + "2E" }]}>
                    {" "}{entryLine.tag}{" "}
                  </Text>
                  {"  "}{entryLine.text}
                </Text>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:      { flex: 1, backgroundColor: "transparent" },
  content:    { padding: 16, gap: 20, paddingBottom: 32 },
  block: {
    backgroundColor: SURFACE.card,
    borderWidth: 1,
    borderColor: SURFACE.cardBorder,
    borderRadius: RADIUS.medium,
    padding: 16,
    gap: 10,
  },
  versionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  version:    { color: COLORS.accent, fontSize: 14, fontFamily: FONTS.monoBold },
  date:       { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular },
  entryTitle: { color: COLORS.text, fontSize: 15, fontFamily: FONTS.bold, marginBottom: 4 },
  tag: {
    fontSize: 11,
    fontFamily: FONTS.monoBold,
    letterSpacing: 1.2,
  },
  draftTag: { color: COLORS.gold, fontSize: 10, fontFamily: FONTS.monoBold, letterSpacing: 2 },
  entryText:   { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, lineHeight: 19 },
  description: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, lineHeight: 20, marginBottom: 4, fontStyle: "italic" },
});
