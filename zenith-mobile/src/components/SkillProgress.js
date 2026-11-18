import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Animated, Easing } from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { useReducedMotion } from "../hooks/useReducedMotion";
import SkillIcon from "./SkillIcon";

const FILL_MS = 550;
const AFTER_LEVEL_UP_FILL_MS = 350;
const LEVEL_UP_CHIP_MS = 220;

// The skill's bar filling from where it was to where it is now — the reward
// screen's answer to "what did that session do for this skill". Level + bar
// only, never an XP number, like the skill cards on the Dashboard. When the
// session crossed a level, the bar fills to the end, the level ticks up, and
// it refills from empty to the new position.
//
// The words are white and only the bar and the icon carry the skill's colour:
// small coloured text did not reach 4.5:1 on every sky (Logic Flow measured
// 4.19:1 even on the darkest panel), while the bar only needs 3:1.
//
// progress: { level_before, level_after, fraction_before, fraction_after },
// as sent by the server. onDone fires once, when the animation has finished or
// has been skipped. skipped jumps straight to the end.
export default function SkillProgress({ skillName, color, progress, onDone, skipped = false }) {
  const reduceMotion = useReducedMotion();
  const fill = useRef(new Animated.Value(progress.fraction_before)).current;
  const chipScale = useRef(new Animated.Value(reduceMotion ? 1 : 0.85)).current;
  const [level, setLevel] = useState(progress.level_before);
  const [leveledUp, setLeveledUp] = useState(false);
  const hasFinished = useRef(false);

  const crossedLevel = progress.level_after > progress.level_before;

  const finish = () => {
    if (hasFinished.current) return;
    hasFinished.current = true;
    onDone();
  };

  const showFinalState = () => {
    fill.setValue(progress.fraction_after);
    setLevel(progress.level_after);
    setLeveledUp(crossedLevel);
    chipScale.setValue(1);
  };

  const popLevelUpChip = () => {
    Animated.timing(chipScale, {
      toValue:         1,
      duration:        LEVEL_UP_CHIP_MS,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  useEffect(() => {
    if (reduceMotion) {
      showFinalState();
      finish();
      return;
    }

    Animated.timing(fill, {
      toValue:         crossedLevel ? 1 : progress.fraction_after,
      duration:        FILL_MS,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (!finished) return;
      if (!crossedLevel) { finish(); return; }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setLevel(progress.level_after);
      setLeveledUp(true);
      popLevelUpChip();
      fill.setValue(0);
      Animated.timing(fill, {
        toValue:         progress.fraction_after,
        duration:        AFTER_LEVEL_UP_FILL_MS,
        easing:          Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(({ finished: refilled }) => { if (refilled) finish(); });
    });

    return () => fill.stopAnimation();
  }, [reduceMotion]);

  // Skip: stop whichever fill is running and land on the final state. Stopping
  // an animation reports finished: false, so the callbacks above ignore it and
  // finish() is only ever called from here.
  useEffect(() => {
    if (!skipped) return;
    fill.stopAnimation();
    showFinalState();
    finish();
  }, [skipped]);

  const width = fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityLabel={`${skillName}, level ${progress.level_after}${crossedLevel ? ", level up" : ""}`}
    >
      <View style={styles.labels}>
        <View style={styles.skillLabelGroup}>
          <SkillIcon skill={skillName} size={14} color={color} />
          <Text style={styles.skillName} numberOfLines={1}>{skillName.toUpperCase()}</Text>
        </View>
        {leveledUp && (
          <Animated.View style={[styles.levelUpChip, { borderColor: color, transform: [{ scale: chipScale }] }]}>
            <Text style={styles.levelUpText}>LEVEL UP</Text>
          </Animated.View>
        )}
        <Text style={styles.level}>LVL {level}</Text>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { width, backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:   { alignSelf: "stretch", gap: 6 },
  labels: { flexDirection: "row", alignItems: "center", gap: 8 },
  skillLabelGroup: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  skillName: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 2, color: COLORS.text },
  levelUpChip: {
    borderWidth:       1,
    borderRadius:      6,
    paddingVertical:   2,
    paddingHorizontal: 6,
  },
  levelUpText: { fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 2, color: COLORS.text },
  level:     { fontFamily: FONTS.monoBold, fontSize: 12, color: COLORS.text },
  track: {
    height:          8,
    borderRadius:    4,
    backgroundColor: "rgba(255,255,255,0.08)",
    overflow:        "hidden",
  },
  fill: { height: "100%", borderRadius: 4 },
});
