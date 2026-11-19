import React, { useState, useEffect, useRef } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, SafeAreaView, Alert, RefreshControl, Animated, Easing,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import IconLabel from "../components/IconLabel";
import SocialEntryCard from "../components/SocialEntryCard";
import { useUser } from "../context/UserContext";
import { useTasks } from "../context/TaskContext";
import { useTheme } from "../context/ThemeContext";
import { claimDailyChallenge, prestigeSkill } from "../services/api";
import StatHUD          from "../components/StatHUD";
import MissionForm      from "../components/MissionForm";
import ContractCard     from "../components/ContractCard";
import DailyChallenge   from "../components/DailyChallenge";
import ScheduledSessionCard from "../components/ScheduledSessionCard";
import StreakStrip      from "../components/StreakStrip";
import onboardingRefs   from "../utils/onboardingRefs";
import { COLORS, WINDOW_COLORS, SKILL_COLORS } from "../constants/colors";
import { skillCardLook, prestigeButtonColor } from "../utils/skillCardLook";
import { todayFor } from "../utils/localDay";
import { estimatedSkillXp } from "../utils/estimatedXp";
import SkillIcon from "../components/SkillIcon";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { FONTS } from "../constants/fonts";
import { RADIUS } from "../constants/layout";
import { CREDITS_ICON } from "../constants/currency";

// severity drives how loud the badge reads: "alert" for a real active penalty
// (the only one that pulses — it's reporting a live state, not decorating),
// "boost" for a positive-but-routine window, "neutral" for everything else.
/** @returns {{ icon: import("../types").IoniconName, text: string, color: string, severity: "alert" | "boost" | "neutral" } | null} */
function getContextHint(user) {
  const hour             = new Date().getHours();
  const streak           = user?.streak ?? 0;
  const daysSinceLast    = user?.days_since_last_session ?? 0;
  const inGrace          = user?.streak_in_grace ?? false;

  // Re-entry greeting takes priority — a gap of 3+ days means showing anything
  // else first (Red Zone, streak count) would feel tone-deaf.
  if (daysSinceLast >= 3) return { icon: "hand-right-outline", text: "Welcome back! Start small, it all counts.", color: "#22d3ee", severity: "neutral" };

  // Grace state — streak is frozen, one session saves it.
  if (inGrace && streak > 0) return { icon: "hourglass-outline", text: `Your ${streak}-day streak is on hold — one session saves it.`, color: "#fb923c", severity: "neutral" };

  if (hour >= 0  && hour < 5)  return { icon: "warning-outline", text: "Red Zone. Rewards are cut in half until 5AM.",   color: WINDOW_COLORS.redZone,   severity: "alert" };
  if (hour >= 8  && hour < 11) return { icon: "sunny-outline",   text: "Peak window — best XP until 11AM.",              color: WINDOW_COLORS.peak,       severity: "boost" };
  if (hour >= 22)               return { icon: "moon-outline",   text: "Hyperfocus window. The best XP of the day.",    color: WINDOW_COLORS.hyperfocus, severity: "boost" };
  // Filled vs outline flame mirrors the app's own active/muted icon convention
  // elsewhere (e.g. the skill picker) — a 7+ day streak reads as more established.
  if (streak >= 7)              return { icon: "flame",         text: `${streak}-day streak. Don't blow it now.`, color: "#fb923c", severity: "neutral" };
  if (streak >= 3)              return { icon: "flame-outline", text: `${streak}-day streak — keep it going.`,    color: "#fb923c", severity: "neutral" };
  return null;
}

// ── Skill card ───────────────────────────────────────────────────────────────
// What the card looks like (border, tint, dimmed or not, the skill's color) is decided
// in utils/skillCardLook.js; this only paints it. The skill's own color goes on the
// icon and the bar so twelve cards can be told apart at a glance. The theme accent stays
// on the level chip, so a bought theme still shows on Home.
function SkillCard({ skill, onPrestige, previewXP = 0, accentColor = "#22d3ee" }) {
  const currentLevel     = skill.current_level ?? 0;
  const currentXP        = skill.current_xp ?? 0;
  const nextLevelXP      = Math.max(skill.next_level_xp ?? 100, 1);
  const prestigeLevel    = skill.prestige_level ?? 0;
  const displayName      = (skill.skill_name || "").toUpperCase();
  const canPrestige      = currentLevel >= 99;

  const look = skillCardLook({
    skill,
    skillColor:    SKILL_COLORS[displayName],
    fallbackColor: accentColor,
    previewXP,
  });
  // A couple of skills' own colors read as this app's error-red or ELITE-gold
  // (Resolve, Recovery) — the Prestige button falls back to the theme accent
  // for just those, so it never looks broken or paywalled. Everything else on
  // the card (icon, progress bar) keeps using look.color directly.
  const prestigeColor = prestigeButtonColor(look.color, accentColor);

  const progressPercent  = Math.min((currentXP / nextLevelXP) * 100, 100);
  // The projected bar is a live, ticking in-session estimate (updates every 10s
  // while a session runs) — it stays a plain static width, never animated, since
  // a fire-once fill animation would just replay on every tick instead of reading
  // as a real progress event. Only the real, completed fill below animates.
  const projectedPercent = previewXP > 0
    ? Math.min(((currentXP + previewXP) / nextLevelXP) * 100, 100)
    : 0;

  const reduceMotion  = useReducedMotion();
  const fillAnimation = useRef(new Animated.Value(progressPercent)).current;
  const mounted       = useRef(false);

  // Mirrors StatHUD's XP bar: skip the first run so the card opens already in
  // place, then fill toward the new value only when this skill's XP actually
  // changes (a session completing), not on every Dashboard poll/refetch.
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    if (reduceMotion) { fillAnimation.setValue(progressPercent); return; }
    Animated.timing(fillAnimation, {
      toValue:         progressPercent,
      duration:        550,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progressPercent]);

  const fillWidth = fillAnimation.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"] });

  return (
    <View style={[
      skillCardStyles.card,
      { borderColor: look.borderColor, backgroundColor: look.backgroundColor },
    ]}>

      <View style={skillCardStyles.headerRow}>
        {/* Only the tile is dimmed on an untrained skill, never the name, so the text
            keeps its contrast. */}
        <View style={[skillCardStyles.iconTile, { backgroundColor: look.color + "26", opacity: look.iconOpacity }]}>
          <SkillIcon skill={skill.skill_name} size={18} color={look.color} />
        </View>
        <Text style={skillCardStyles.skillName} numberOfLines={1}>{displayName}</Text>
      </View>

      <View style={skillCardStyles.levelRow}>
        <View style={skillCardStyles.levelBadge}>
          <Text style={[skillCardStyles.levelText, { color: accentColor }]}>LVL {currentLevel}</Text>
        </View>
        {prestigeLevel > 0 && (
          <View
            style={skillCardStyles.prestigeBadge}
            accessible
            accessibilityLabel={`Prestige ${prestigeLevel}`}
          >
            <Text style={skillCardStyles.prestigeBadgeText} numberOfLines={1}>
              ✦ {prestigeLevel}
            </Text>
          </View>
        )}
      </View>

      {canPrestige ? (
        <TouchableOpacity
          style={[
            skillCardStyles.prestigeButton,
            { backgroundColor: prestigeColor + "26", shadowColor: prestigeColor },
          ]}
          onPress={() => onPrestige(skill.skill_name)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`Prestige ${skill.skill_name}`}
          accessibilityHint="Resets this skill to level 1, permanently unlocking Red Zone immunity and a stacking ten percent XP bonus for this skill."
        >
          <Text style={[skillCardStyles.prestigeButtonLabel, { color: prestigeColor }]}>Prestige ✦</Text>
        </TouchableOpacity>
      ) : (
        <View style={skillCardStyles.progressTrack}>
          {projectedPercent > progressPercent && (
            <View style={[skillCardStyles.progressProjected, { width: `${projectedPercent}%` }]} />
          )}
          <Animated.View style={[
            skillCardStyles.progressFill,
            { width: fillWidth, backgroundColor: look.color },
          ]} />
        </View>
      )}

    </View>
  );
}

const skillCardStyles = StyleSheet.create({
  card: {
    width:             "48.5%",
    borderWidth:       1,
    borderRadius:      RADIUS.medium,
    paddingVertical:   10,
    paddingHorizontal: 10,
    minHeight:         84,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 6 },
  iconTile:  { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },

  levelRow:      { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 6, overflow: "hidden" },
  levelBadge:    { backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, flexShrink: 0 },
  levelText:     { fontFamily: FONTS.bold, fontSize: 10, fontWeight: "700", letterSpacing: 0.5 },
  // Persists next to the level badge at every prestige count, uncapped — the
  // level number resets on Prestige, this doesn't, so the achievement never
  // reads as erased.
  prestigeBadge:     { backgroundColor: "rgba(251,191,36,0.12)", borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, flexShrink: 1 },
  prestigeBadgeText: { color: "#fbbf24", fontSize: 9, fontFamily: FONTS.bold, fontWeight: "800", letterSpacing: 0.3 },

  skillName:  { flex: 1, fontFamily: FONTS.bold, fontSize: 12, fontWeight: "700", color: "rgba(255,255,255,0.92)", letterSpacing: -0.1 },

  progressTrack:     { height: 4, backgroundColor: "rgba(255,255,255,0.07)", borderRadius: 20, overflow: "hidden", marginTop: 2 },
  progressFill:      { height: "100%", borderRadius: 20 },
  progressProjected: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.18)" },

  // Background/shadow color is set per-skill at the call site (look.color,
  // the same color already painting this card's icon tile and progress bar)
  // instead of a fixed hue here — gold specifically was already spoken for as
  // the ELITE-tier marker elsewhere in the app, and Prestige is deliberately
  // free on every tier, so a gold CTA risked reading as a paid upsell. Tinted
  // fill + colored text instead of a solid fill, matching this card's other
  // prestige surface (prestigeBadge below) rather than inventing a new look.
  prestigeButton: {
    marginTop:         10,
    borderRadius:      RADIUS.medium,
    paddingVertical:   14,
    paddingHorizontal: 10,
    alignItems:        "center",
    // Static glow, not animated — this button can sit on the Dashboard for
    // days before someone acts on it, so it needs to stand out every time
    // without looping motion on a screen people open dozens of times a day.
    shadowOffset:  { width: 0, height: 0 },
    shadowRadius:  10,
    shadowOpacity: 0.6,
    elevation:     6,
  },
  prestigeButtonLabel: { fontFamily: FONTS.black, fontSize: 13, fontWeight: "800", letterSpacing: -0.1 },
});

// ── Dashboard ─────────────────────────────────────────────────────────────────
export default function DashboardScreen() {
  const { user, fetchUser, refreshToken, markAchievementsUnseen } = useUser();
  const { accentColor } = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  // True while a finger is dragging the duration ruler: the page must not scroll
  // with it, even when the swipe drifts a little up or down.
  const [scrubbingRuler, setScrubbingRuler] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchUser();
    setRefreshing(false);
  };
  const {
    contracts, handleCreateTask, handleAbort,
    addNotification, setPrestigeData,
  } = useTasks();

  const skills       = user?.mastery ?? [];
  const hint         = getContextHint(user);
  const reduceMotion = useReducedMotion();
  const waveRotation = useRef(new Animated.Value(0)).current;
  const redZonePulse = useRef(new Animated.Value(1)).current;

  // The Red Zone dot pulses because it's reporting a real, currently-active
  // state — rewards actually are halved right now — not decorating an idle
  // screen. The one looping animation on this screen, and it earns the
  // exception: it stops the instant severity isn't "alert", so it never runs
  // for Peak/Hyperfocus/streak, only for the one state that's a live penalty.
  useEffect(() => {
    if (hint?.severity !== "alert" || reduceMotion) { redZonePulse.setValue(1); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(redZonePulse, { toValue: 0.35, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
        Animated.timing(redZonePulse, { toValue: 1,    duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [hint?.severity, reduceMotion]);

  // Re-entry hand icon waves hello a couple of times, then settles — a one-off
  // gesture, not a persistent loop, so it reads as a greeting and not a tic.
  useEffect(() => {
    if (hint?.icon !== "hand-right-outline") return;
    if (reduceMotion) { waveRotation.setValue(0); return; }
    waveRotation.setValue(0);
    Animated.sequence([
      Animated.timing(waveRotation, { toValue: 1, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }),
      Animated.timing(waveRotation, { toValue: -1, duration: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
      Animated.timing(waveRotation, { toValue: 1,  duration: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
      Animated.timing(waveRotation, { toValue: 0,  duration: 200, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
    ]).start();
  }, [hint?.icon, reduceMotion]);
  const today        = todayFor(user);
  const claimedToday = !!user?.daily_challenge_claimed_date &&
    user.daily_challenge_claimed_date.slice(0, 10) === today;

  const handleDailyChallengeClaim = async () => {
    try {
      await refreshToken();
      const res = await claimDailyChallenge();
      addNotification({ type: "success", message: `${CREDITS_ICON} +${res.data.credits_earned} Credits — challenge complete!` });
      await fetchUser();
    } catch (err) {
      if (err.response?.status === 409) {
        addNotification({ type: "info", message: "Already claimed today." });
        fetchUser();
      }
    }
  };

  const handlePrestige = (skillName) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    Alert.alert(
      "Prestige Skill?",
      `Are you sure you want to reset ${skillName} to Level 1?\n\nYou'll unlock permanent Red Zone immunity for this skill, a stacking +10% XP bonus, and a Credits reward.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Prestige",
          style: "destructive",
          onPress: async () => {
            try {
              await refreshToken();
              const res = await prestigeSkill(skillName);
              if (res.data?.success) {
                fetchUser();
                if ((res.data.achievements_unlocked ?? []).length > 0) markAchievementsUnseen();
                if (setPrestigeData) {
                  setPrestigeData({
                    skillName,
                    prestigeLevel:   res.data.skill?.prestige_level ?? 1,
                    creditReward:    res.data.drop?.credits_earned ?? 0,
                    redzoneImmunity: Boolean(res.data.redzoneImmunity),
                  });
                }
              }
            } catch {
              addNotification({ type: "error", message: "Prestige failed." });
            }
          },
        },
      ]
    );
  };

  const activeCount = contracts.length;

  // Track how far through the active session we are (updates every 10s)
  const [elapsedFraction, setElapsedFraction] = useState(0);
  useEffect(() => {
    if (contracts.length === 0) { setElapsedFraction(0); return; }
    const activeContract = contracts[0];
    const deadline = activeContract.deadline ? Date.parse(activeContract.deadline) : null;
    if (!deadline) return;
    const totalMs = (Number(activeContract.duration_minutes) || 30) * 60 * 1000;
    const tick = () => {
      const elapsed = Math.max(0, totalMs - (deadline - Date.now()));
      setElapsedFraction(Math.min(elapsed / totalMs, 1));
    };
    tick();
    const id = setInterval(tick, 10000);
    return () => clearInterval(id);
  }, [contracts]);

  const activeSkillName = contracts[0]?.skill_name?.toUpperCase();
  // The skill's own share of the reward, not the stake — the stake is the account-wide
  // XP, and previewing it here overstated the bar by roughly the size of the skill
  // bonus itself. Comes from the same estimate the session screen's REWARD reads.
  const activeSkillXp   = estimatedSkillXp(contracts[0]);

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView
        ref={onboardingRefs.dashboardScroll}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        scrollEnabled={!scrubbingRuler}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accentColor} />}
      >
        <View ref={onboardingRefs.statHud} onLayout={event => { onboardingRefs.sectionYs.current.statHud = event.nativeEvent.layout.y; }}>
          <StatHUD user={user} accentColor={accentColor} />
        </View>

        {/* Context hint — a real status badge, weight scaled to severity, not
            flat text regardless of whether it's an active penalty or a streak FYI. */}
        {hint && (
          <View style={[
            styles.hintBadge,
            hint.severity === "alert" && { borderColor: hint.color + "55", backgroundColor: hint.color + "14" },
            hint.severity === "boost" && { borderColor: hint.color + "40", backgroundColor: hint.color + "0f" },
          ]}>
            {hint.icon === "hand-right-outline" ? (
              <Animated.View style={{
                transform: [{
                  rotate: waveRotation.interpolate({ inputRange: [-1, 1], outputRange: ["-22deg", "22deg"] }),
                }],
              }}>
                <Ionicons name={hint.icon} size={14} color={hint.color ?? accentColor} />
              </Animated.View>
            ) : hint.severity === "alert" ? (
              <Animated.View style={[styles.hintDot, { backgroundColor: hint.color, opacity: redZonePulse }]} />
            ) : (
              <Ionicons name={hint.icon} size={14} color={hint.color ?? accentColor} />
            )}
            <Text style={[
              styles.hintText,
              { color: hint.color ?? COLORS.text },
              hint.severity === "alert" && styles.hintTextAlert,
            ]}>{hint.text}</Text>
          </View>
        )}

        {/* A scheduled Focus Together session, only when it is almost time */}
        <ScheduledSessionCard />

        {/* Running sessions take the slot the mission form uses when idle, so the
            one thing that matters right now is always first under the HUD, not
            below the daily challenge and streak. */}
        {activeCount > 0 && (
          <View ref={onboardingRefs.contracts} onLayout={event => { onboardingRefs.sectionYs.current.contracts = event.nativeEvent.layout.y; }}>
            <IconLabel icon="flash-outline" textStyle={styles.sectionLabel}>ACTIVE TASKS</IconLabel>
            {contracts.map(contract => (
              <ContractCard
                key={contract.id}
                contract={contract}
                onAbort={handleAbort}
              />
            ))}
          </View>
        )}

        {/* Mission form (only when no active tasks) */}
        {activeCount === 0 && (
          <View ref={onboardingRefs.mission} onLayout={event => { onboardingRefs.sectionYs.current.mission = event.nativeEvent.layout.y; }}>
            <MissionForm
              onStart={handleCreateTask}
              accentColor={accentColor}
              onScrubbingChange={setScrubbingRuler}
            />
          </View>
        )}

        {/* Daily challenge */}
        <DailyChallenge
          sessionsToday={Number(user?.sessions_today ?? 0)}
          minutesToday={Number(user?.minutes_today  ?? 0)}
          skillsToday={Number(user?.skills_today    ?? 0)}
          claimedToday={claimedToday}
          onClaim={handleDailyChallengeClaim}
          challengeIndex={user?.daily_challenge_index ?? null}
          rewardCredits={user?.daily_challenge_reward ?? null}
          today={today}
        />

        <StreakStrip last7Days={user?.last_7_days ?? []} today={today} />

        <SocialEntryCard />

        {/* Skills grid */}
        {skills.length > 0 && (
          <View ref={onboardingRefs.skills} onLayout={event => { onboardingRefs.sectionYs.current.skills = event.nativeEvent.layout.y; }}>
            <IconLabel icon="layers-outline" textStyle={styles.sectionLabel}>SKILLS</IconLabel>
            <View style={styles.skillGrid}>
              {skills.map(skill => (
                <SkillCard
                  key={skill.skill_name}
                  skill={skill}
                  onPrestige={handlePrestige}
                  accentColor={accentColor}
                  previewXP={
                    activeSkillName === skill.skill_name?.toUpperCase()
                      ? Math.floor(activeSkillXp * elapsedFraction)
                      : 0
                  }
                />
              ))}
            </View>
          </View>
        )}

        {activeCount === 0 && skills.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>◆</Text>
            <Text style={styles.emptyText}>Start a session to begin building your skills.</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:          { flex: 1, backgroundColor: "transparent" },
  scroll:        { flex: 1 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 40 },

  hintBadge: {
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "center",
    gap:               8,
    paddingVertical:   8,
    paddingHorizontal: 12,
    borderRadius:      10,
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.06)",
    backgroundColor:   "rgba(255,255,255,0.03)",
  },
  hintDot:       { width: 7, height: 7, borderRadius: 4 },
  hintText:      { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.semiBold, flexShrink: 1, textAlign: "center" },
  hintTextAlert: { fontFamily: FONTS.bold },

  sectionLabel: {
    color:         "rgba(255,255,255,0.55)",
    fontSize: 11,
    fontFamily:    FONTS.bold,
    letterSpacing: 2.5,
    marginBottom:  6,
  },
  skillGrid: {
    flexDirection: "row",
    flexWrap:      "wrap",
    // Row's default alignItems is "stretch", which forces every card sharing a
    // row to match the tallest one — so a skill with the Prestige button visible
    // was stretching the unrelated card beside it to match. flex-start lets each
    // card size to its own content; minHeight below still keeps short ones even.
    alignItems:    "flex-start",
    gap:           6,
  },
  empty:     { alignItems: "center", paddingVertical: 32, gap: 8 },
  emptyIcon: { color: COLORS.border, fontSize: 24 },
  emptyText: { color: COLORS.textMuted, fontSize: 14, fontFamily: FONTS.regular, textAlign: "center" },
});
