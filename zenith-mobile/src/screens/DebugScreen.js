import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, ScrollView } from "react-native";
import * as Haptics from "expo-haptics";
import ScreenHeader from "../components/ScreenHeader";
import DebugPreviewLayer from "../components/DebugPreviewLayer";
import SkillCard from "../components/SkillCard";
import {
  SCREEN_LINKS, SKILL_CARD_PREVIEWS, PRESTIGE_SHEET_PREVIEWS, PRESTIGE_PREVIEWS, LEVEL_UP_PREVIEWS, NEW_RANK_PREVIEWS, RANK_STEP_PREVIEWS, DROP_PREVIEWS, REWARD_SCREEN_PREVIEWS, LOADING_PREVIEWS, PLAN_MOMENT_PREVIEWS,
} from "../constants/debugPreviewData";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SPACING, SURFACE } from "../constants/layout";

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel} accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

function PreviewRow({ label, detail = "", onPress }) {
  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`Preview ${label}`}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
    >
      <Text style={styles.rowLabel}>{label}</Text>
      {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
    </TouchableOpacity>
  );
}

export default function DebugScreen({ navigation }) {
  const [preview, setPreview] = useState(null);
  const open = (nextPreview) => () => setPreview(nextPreview);

  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Debug" subtitle="Development builds only" onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.content}>
        <Section title="Open a screen">
          {SCREEN_LINKS.map(link => (
            <PreviewRow key={link.route} label={link.label} detail={link.detail} onPress={() => navigation.navigate(link.route)} />
          ))}
        </Section>

        <Section title="Reward screen">
          {REWARD_SCREEN_PREVIEWS.map(sample => (
            <PreviewRow key={sample.label} label={sample.label} detail={sample.detail} onPress={open({ kind: "rewardScreen", sample })} />
          ))}
        </Section>

        <Section title="Loot drop">
          {DROP_PREVIEWS.map(item => (
            <PreviewRow key={item.label} label={item.label} onPress={open({ kind: "drop", drop: item.drop })} />
          ))}
        </Section>

        <Section title="Level-up modal">
          {LEVEL_UP_PREVIEWS.map(item => (
            <PreviewRow key={item.label} label={item.label} detail={item.detail} onPress={open({ kind: "levelUp", data: item.data })} />
          ))}
        </Section>

        <Section title="Rank ladder, new ranks">
          {NEW_RANK_PREVIEWS.map(item => (
            <PreviewRow key={item.label} label={item.label} onPress={open({ kind: "levelUp", data: item.data })} />
          ))}
        </Section>

        <Section title="Rank ladder, steps inside a rank">
          {RANK_STEP_PREVIEWS.map(item => (
            <PreviewRow key={item.label} label={item.label} onPress={open({ kind: "levelUp", data: item.data })} />
          ))}
        </Section>

        <Section title="Prestige">
          {PRESTIGE_SHEET_PREVIEWS.map(item => (
            <PreviewRow key={item.label} label={item.label} onPress={open({ kind: "prestigeSheet", skill: item.skill, hasEverPrestiged: item.hasEverPrestiged })} />
          ))}
          <View style={styles.cards}>
            {SKILL_CARD_PREVIEWS.map(item => (
              <SkillCard key={item.label} skill={item.skill} onPrestige={() => open({ kind: "prestigeSheet", skill: item.skill, hasEverPrestiged: false })()} />
            ))}
          </View>
          <Text style={styles.cardsNote}>Skill cards: ready, prestiged once, three times and twelve times, ready again, and never trained.</Text>
        </Section>

        <Section title="Celebrations">
          {PRESTIGE_PREVIEWS.map(item => (
            <PreviewRow key={item.label} label={item.label} detail={item.detail} onPress={open({ kind: "prestige", data: item.data })} />
          ))}
          <PreviewRow label="Leaderboard win" detail="Hidden with the leaderboard" onPress={open({ kind: "leaderboardWin" })} />
        </Section>

        <Section title="Purchase card">
          {PLAN_MOMENT_PREVIEWS.map(item => (
            <PreviewRow key={item.label} label={item.label} onPress={open({ kind: "planMoment", moment: item.moment })} />
          ))}
        </Section>

        <Section title="Popups and states">
          <PreviewRow label="Onboarding" detail="The first-run walkthrough" onPress={open({ kind: "onboarding" })} />
          <PreviewRow label="What's new" detail="The last three releases" onPress={open({ kind: "whatsNew" })} />
          <PreviewRow label="Skill picker" detail="The Choose a skill grid" onPress={open({ kind: "skillPicker" })} />
          <PreviewRow label="Notification toasts" detail="Every kind, for six seconds" onPress={open({ kind: "toasts" })} />
          <PreviewRow label="Launch hand-off" detail="The T finishes and melts into the sky" onPress={open({ kind: "handoff" })} />
          {LOADING_PREVIEWS.map(item => (
            <PreviewRow key={item.label} label={item.label} detail={item.detail} onPress={open({ kind: "loading", error: item.error })} />
          ))}
        </Section>
      </ScrollView>

      <DebugPreviewLayer preview={preview} onClose={() => setPreview(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  content: { padding: SPACING.screenPadding, gap: 24, paddingBottom: 48 },

  section: { gap: 10 },
  sectionLabel: {
    color:         "#ffffff",
    fontSize:      12,
    letterSpacing: 2,
    textTransform: "uppercase",
    fontFamily:    FONTS.bold,
  },

  cards:     { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 10 },
  cardsNote: { color: "rgba(255,255,255,0.8)", fontSize: 12, fontFamily: FONTS.regular },

  row: {
    gap:               4,
    borderWidth:       1,
    borderColor:       SURFACE.cardBorder,
    borderRadius:      RADIUS.large,
    paddingVertical:   14,
    paddingHorizontal: 16,
    backgroundColor:   SURFACE.readable,
  },
  rowLabel:  { color: COLORS.text, fontSize: 15, fontFamily: FONTS.semiBold },
  rowDetail: { color: "rgba(255,255,255,0.8)", fontSize: 12, fontFamily: FONTS.regular },
});
