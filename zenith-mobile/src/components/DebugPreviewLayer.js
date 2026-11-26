import React, { useEffect, useState } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet, SafeAreaView } from "react-native";
import SolarBackdrop from "./SolarBackdrop";
import LevelUpModal from "./LevelUpModal";
import PrestigeCinematic from "./PrestigeCinematic";
import LeaderboardWinCinematic from "./LeaderboardWinCinematic";
import DropReveal from "./DropReveal";
import RewardCeremony from "./RewardCeremony";
import OnboardingModal from "./OnboardingModal";
import WhatsNewModal from "./WhatsNewModal";
import SkillPickerModal from "./SkillPickerModal";
import LoadingScreen from "./LoadingScreen";
import PrestigeSheet from "./PrestigeSheet";
import { PlanMomentView } from "./PlanMoment";
import { planCardContent } from "../utils/planCard";
import NotificationToast from "./NotificationToast";
import { WHATS_NEW_RELEASES } from "../constants/whatsNew";
import { DEBUG_CONTRACT, LEADERBOARD_WIN_PREVIEW, TOAST_SAMPLES } from "../constants/debugPreviewData";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SURFACE } from "../constants/layout";
import { LAUNCH_TONE_CEILING } from "../utils/launchTone";

const TOAST_VISIBLE_MS = 6000;
const COLLECT_DELAY_MS = 700;

// A full-screen stage on the live sky, for the previews that are not modals of
// their own. The Close pill is always reachable, so a preview can never trap you.
function Stage({ onClose, children }) {
  return (
    <Modal animationType="none" visible onRequestClose={onClose}>
      <SolarBackdrop>
        <SafeAreaView style={styles.stage}>
          <TouchableOpacity
            style={styles.closePill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close preview"
          >
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
          {children}
        </SafeAreaView>
      </SolarBackdrop>
    </Modal>
  );
}

// Pretends to be the server: waits a moment, then answers the way a real
// collect would, or fails the way a real one would.
function collectFromSample(sample) {
  return () => new Promise((resolve, reject) => {
    setTimeout(() => {
      if (sample.failure) reject(Object.assign(new Error(sample.failure.message), { response: sample.failure.response }));
      else resolve(sample.result);
    }, COLLECT_DELAY_MS);
  });
}

// The hand-off, over the live sky with a stand-in for the app. Replay runs it again.
function HandoffPreview({ onClose }) {
  const [run, setRun] = useState(0);
  return (
    <Modal animationType="none" visible onRequestClose={onClose}>
      <SolarBackdrop>
        <SafeAreaView style={styles.stage}>
          <View style={styles.pillRow}>
            <TouchableOpacity style={styles.pill} onPress={() => setRun(count => count + 1)} accessibilityRole="button" accessibilityLabel="Replay hand-off">
              <Text style={styles.closeText}>Replay</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close preview">
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </SolarBackdrop>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <LoadingScreen key={run} leaving startTone={LAUNCH_TONE_CEILING} />
      </View>
    </Modal>
  );
}

function ToastPreview({ onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, TOAST_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [onClose]);
  return <NotificationToast notifications={TOAST_SAMPLES} />;
}

function SkillPickerPreview({ onClose }) {
  const [selected, setSelected] = useState("Vitality");
  return <SkillPickerModal visible selected={selected} onSelect={setSelected} onClose={onClose} />;
}

// A celebration, and the Prestige sheet that "Prestige now" leads to, with nothing sent.
function LevelUpPreview({ data, onClose }) {
  const [prestigeName, setPrestigeName] = useState(null);

  if (!prestigeName) return <LevelUpModal data={data} onDismiss={onClose} onPrestigeNow={setPrestigeName} />;

  const color = SKILL_COLORS[prestigeName.toUpperCase()] ?? COLORS.accent;
  return (
    <PrestigeSheet
      skill={{ skill_name: prestigeName, prestige_level: data.prestigeLevelBefore }} color={color} buttonColor={color}
      hasEverPrestiged={data.prestigeLevelBefore > 0}
      onConfirm={() => new Promise(resolve => setTimeout(() => resolve({ ok: true }), COLLECT_DELAY_MS))}
      onClose={onClose}
    />
  );
}

// What is on screen for the preview chosen on the Debug screen. `preview` is
// { kind, ...} and null means nothing is open.
export default function DebugPreviewLayer({ preview, onClose }) {
  if (!preview) return null;

  switch (preview.kind) {
    case "levelUp":
      return <LevelUpPreview data={preview.data} onClose={onClose} />;

    case "prestige":
      return <PrestigeCinematic {...preview.data} onDismiss={onClose} />;

    case "leaderboardWin":
      return <LeaderboardWinCinematic {...LEADERBOARD_WIN_PREVIEW} onDismiss={onClose} />;

    case "drop":
      return (
        <Stage onClose={onClose}>
          <View style={styles.center}>
            <DropReveal drop={preview.drop} onDone={() => {}} />
          </View>
        </Stage>
      );

    case "rewardScreen":
      return (
        <Stage onClose={onClose}>
          <RewardCeremony
            contract={DEBUG_CONTRACT}
            skillColor={COLORS.accent}
            onComplete={collectFromSample(preview.sample)}
            onFinished={onClose}
          />
        </Stage>
      );

    // Full screen on its own, not inside the Stage, because the T sits at the exact centre of the window.
    case "loading":
      return (
        <Modal animationType="none" visible onRequestClose={onClose}>
          <LoadingScreen error={preview.error} onRetry={onClose} onSignOut={onClose} />
          <SafeAreaView style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <TouchableOpacity style={styles.closePill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close preview">
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </Modal>
      );

    case "prestigeSheet": {
      const skillColor = SKILL_COLORS[preview.skill.skill_name.toUpperCase()] ?? COLORS.accent;
      return (
        <PrestigeSheet
          skill={preview.skill} color={skillColor} buttonColor={skillColor} hasEverPrestiged={preview.hasEverPrestiged}
          onConfirm={() => new Promise(resolve => setTimeout(() => resolve({ ok: true }), COLLECT_DELAY_MS))}
          onClose={onClose}
        />
      );
    }

    // Over the live sky, as it would sit over any screen.
    case "planMoment":
      return (
        <Modal animationType="none" visible onRequestClose={onClose}>
          <SolarBackdrop>
            <PlanMomentView content={planCardContent(preview.moment)} onDismiss={onClose} />
          </SolarBackdrop>
        </Modal>
      );

    case "handoff":
      return <HandoffPreview onClose={onClose} />;

    case "onboarding":
      return <OnboardingModal visible userId="debug" navigation={null} onClose={onClose} />;

    case "whatsNew":
      return <WhatsNewModal visible release={WHATS_NEW_RELEASES[WHATS_NEW_RELEASES.length - 1]} missedCount={0} onClose={onClose} onSeeAll={onClose} />;

    case "skillPicker":
      return <SkillPickerPreview onClose={onClose} />;

    case "toasts":
      return <ToastPreview onClose={onClose} />;

    default:
      return null;
  }
}

const styles = StyleSheet.create({
  stage:  { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  closePill: {
    alignSelf:         "flex-end",
    marginRight:       16,
    marginTop:         8,
    paddingVertical:   8,
    paddingHorizontal: 16,
    borderRadius:      999,
    borderWidth:       1,
    borderColor:       SURFACE.cardBorder,
    backgroundColor:   SURFACE.readable,
    zIndex:            10,
  },
  pillRow: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginRight: 16, marginTop: 8 },
  pill: {
    paddingVertical:   8,
    paddingHorizontal: 16,
    borderRadius:      999,
    borderWidth:       1,
    borderColor:       SURFACE.cardBorder,
    backgroundColor:   SURFACE.readable,
  },
  closeText: { color: COLORS.text, fontSize: 13, fontFamily: FONTS.semiBold },
});
