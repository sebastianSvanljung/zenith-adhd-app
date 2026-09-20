import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Animated, Easing } from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { useReducedMotion } from "../hooks/useReducedMotion";
import SkillIcon from "./SkillIcon";

const FILL_MS = 550;
const AFTER_LEVEL_UP_FILL_MS = 350;

// The skill's bar filling from where it was to where it is now — the reward
// screen's answer to "what did that session do for this skill". Level + bar
// only, never an XP number, like the skill cards on the Dashboard. When the
// session crossed a level, the bar fills to the end, the level ticks up, and
// it refills from empty to the new position.
//
// progress: { level_before, level_after, fraction_before, fraction_after },
// as sent by the server. onDone fires once, when the animation has finished.
export default function SkillProgress({ skillName, color, progress, onDone }) {
  const reduceMotion = useReducedMotion();
  const fill = useRef(new Animated.Value(progress.fraction_before)).current;
  const [level, setLevel] = useState(progress.level_before);
  const [leveledUp, setLeveledUp] = useState(false);

  useEffect(() => {
    const crossedLevel = progress.level_after > progress.level_before;

    if (reduceMotion) {
      fill.setValue(progress.fraction_after);
      setLevel(progress.level_after);
      setLeveledUp(crossedLevel);
      onDone();
      return;
    }

    Animated.timing(fill, {
      toValue:         crossedLevel ? 1 : progress.fraction_after,
      duration:        FILL_MS,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (!finished) return;
      if (!crossedLevel) { onDone(); return; }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setLevel(progress.level_after);
      setLeveledUp(true);
      fill.setValue(0);
      Animated.timing(fill, {
        toValue:         progress.fraction_after,
        duration:        AFTER_LEVEL_UP_FILL_MS,
        easing:          Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(({ finished: refilled }) => { if (refilled) onDone(); });
    });

    return () => fill.stopAnimation();
  }, []);

  const width = fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityLabel={`${skillName}, level ${progress.level_after}${progress.level_after > progress.level_before ? ", level up" : ""}`}
    >
      <View style={styles.labels}>
        <View style={styles.skillLabelGroup}>
          <Text style={[styles.skillName, { color }]} numberOfLines={1}>{skillName.toUpperCase()}</Text>
          <SkillIcon skill={skillName} size={14} color={color} />
        </View>
        {leveledUp && <Text style={[styles.levelUp, { color }]}>LEVEL UP</Text>}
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
  skillName: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 2 },
  levelUp:   { fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 2 },
  level:     { fontFamily: FONTS.monoBold, fontSize: 12, color: COLORS.text },
  track: {
    height:          8,
    borderRadius:    4,
    backgroundColor: "rgba(255,255,255,0.08)",
    overflow:        "hidden",
  },
  fill: { height: "100%", borderRadius: 4 },
});
