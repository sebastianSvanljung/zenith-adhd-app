import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import * as Haptics from "expo-haptics";
import SectionCard from "./SectionCard";
import AppButton from "./AppButton";
import DeepFocusInfoModal from "./DeepFocusInfoModal";
import { useDeepFocusSwitch } from "../hooks/useDeepFocusSwitch";
import { useTasks } from "../context/TaskContext";
import { describeSelection } from "../services/deepFocus";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS } from "../constants/layout";

const STEPS = [
  "Choose the apps to close.",
  "Switch on Deep Focus Mode when you start a session.",
  "They open again when you finish.",
];

const ACCESS_PROBLEMS = {
  refused: { title: "Screen Time access wasn't allowed", action: "Try again" },
  removed: { title: "Screen Time access is off",         action: "Allow again" },
};

// Changing the list mid-session could leave the old apps closed, so it waits until after.
function useSessionIsBlocking() {
  const { contracts, deepFocus } = useTasks();
  const { record } = deepFocus;
  if (!record || record.turnedOff) return false;

  const session = contracts.find(contract => String(contract.id) === record.sessionId);
  if (!session) return false;
  return Boolean(session.paused_at) || Date.parse(session.deadline) > Date.now();
}

/** Settings' Deep Focus section: how to use it, and which apps it closes. */
export default function DeepFocusCard() {
  const { counts, problem, turnOn, changeApps } = useDeepFocusSwitch();
  const sessionIsBlocking = useSessionIsBlocking();
  const [showInfo, setShowInfo] = useState(false);

  const accessProblem = ACCESS_PROBLEMS[problem];
  const hasChoice = counts.apps + counts.categories + counts.websites > 0;

  const press = action => () => {
    Haptics.selectionAsync();
    action();
  };

  let body;
  if (sessionIsBlocking) {
    body = <StatusBox title="A session is running" detail="You can change your apps when it ends." />;
  } else if (accessProblem) {
    body = (
      <>
        <StatusBox title={accessProblem.title} detail="Your apps stay open until you allow it." />
        <AppButton label={accessProblem.action} onPress={press(turnOn)} />
      </>
    );
  } else {
    body = (
      <>
        {STEPS.map((step, stepIndex) => (
          <View key={step} style={styles.step} accessible>
            <Text style={styles.stepNumber}>{stepIndex + 1}</Text>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
        {hasChoice ? (
          <>
            <StatusBox title={describeSelection(counts)} detail="Closed while a Deep Focus session runs" />
            <AppButton label="Change apps" variant="secondary" onPress={press(changeApps)} />
          </>
        ) : (
          <AppButton label="Choose apps" onPress={press(turnOn)} />
        )}
      </>
    );
  }

  return (
    <SectionCard title="Deep Focus" detail="Free">
      {body}
      <TouchableOpacity
        style={styles.infoLink}
        onPress={press(() => setShowInfo(true))}
        accessibilityRole="button"
        accessibilityLabel="What is Deep Focus?"
      >
        <Text style={styles.infoLinkText}>What is Deep Focus?</Text>
      </TouchableOpacity>
      <DeepFocusInfoModal visible={showInfo} onClose={() => setShowInfo(false)} />
    </SectionCard>
  );
}

/** @param {{ title: string, detail: string }} props */
function StatusBox({ title, detail }) {
  return (
    <View style={styles.statusBox} accessible>
      <Text style={styles.statusTitle}>{title}</Text>
      <Text style={styles.statusDetail}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  step:       { flexDirection: "row", alignItems: "baseline", gap: 12 },
  stepNumber: { width: 14, color: COLORS.deepFocusLink, fontSize: 12, fontFamily: FONTS.monoBold },
  stepText:   { flex: 1, color: COLORS.white, fontSize: 13, lineHeight: 19, fontFamily: FONTS.regular },

  statusBox: {
    gap:               2,
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.14)",
    borderRadius:      RADIUS.medium,
    paddingHorizontal: 14,
    paddingVertical:   12,
  },
  statusTitle:  { color: COLORS.white, fontSize: 14, fontFamily: FONTS.bold },
  statusDetail: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular },

  infoLink:     { minHeight: 32, alignItems: "center", justifyContent: "center" },
  infoLinkText: { color: COLORS.deepFocusLink, fontSize: 12, fontFamily: FONTS.bold },
});
