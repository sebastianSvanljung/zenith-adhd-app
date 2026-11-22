import React from "react";
import { View, StyleSheet } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../constants/colors";
import { glyphFor, decorationFor } from "../constants/achievementLook";
import LitDisc from "./LitDisc";
import DiscDecoration, { DISC_SHARE } from "./DiscDecoration";

const RIM_WIDTH = 2;
const ARC_WIDTH = 3;

const GLYPH_COLOR = {
  lit:      COLORS.onAccent,
  progress: "rgba(255,255,255,0.9)",
  locked:   "rgba(255,255,255,0.6)",
};

/**
 * One achievement as a round medallion. Lit means earned: filled in the theme colour with a
 * white rim. In progress is a dark disc with a white arc filling round it. Locked is a
 * dashed rim. `size` is the whole footprint, decoration included.
 *
 * @param {{
 *   achievementKey: string,
 *   category: string,
 *   rarity?: string | null,
 *   state: "lit" | "progress" | "locked",
 *   progress?: number,
 *   accentColor: string,
 *   size?: number,
 *   glow?: boolean,
 * }} props
 */
export default function AchievementMedallion({
  achievementKey, category, rarity = null, state, progress = 0, accentColor, size = 72, glow = false,
}) {
  const glyph = (
    <Ionicons name={glyphFor(achievementKey, category)} size={Math.round(size * 0.34)} color={GLYPH_COLOR[state]} />
  );

  if (state === "lit") {
    return (
      <LitDisc size={size} color={accentColor} decoration={decorationFor(rarity)} glow={glow}>
        {glyph}
      </LitDisc>
    );
  }

  const center        = size / 2;
  const radius        = size * DISC_SHARE;
  const circumference = 2 * Math.PI * radius;
  const decoration    = state === "locked" ? decorationFor(null) : decorationFor(rarity);

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {state === "progress" && (
          <>
            <Circle cx={center} cy={center} r={radius} fill="rgba(0,0,0,0.35)" />
            <Circle cx={center} cy={center} r={radius} fill="none" stroke="#ffffff" strokeOpacity={0.25} strokeWidth={ARC_WIDTH} />
            <Circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="#ffffff"
              strokeWidth={ARC_WIDTH}
              strokeLinecap="round"
              strokeDasharray={[circumference * Math.min(Math.max(progress, 0), 1), circumference]}
              rotation={-90}
              origin={`${center}, ${center}`}
            />
          </>
        )}

        {state === "locked" && (
          <Circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="#ffffff"
            strokeOpacity={0.6}
            strokeWidth={RIM_WIDTH}
            strokeDasharray={[3, 4]}
          />
        )}

        <DiscDecoration size={size} decoration={decoration} />
      </Svg>

      <View style={styles.glyph} pointerEvents="none">
        {glyph}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  glyph: {
    position:       "absolute",
    top:            0,
    right:          0,
    bottom:         0,
    left:           0,
    alignItems:     "center",
    justifyContent: "center",
  },
});
