import React from "react";
import { View, StyleSheet } from "react-native";
import Svg, { Circle, Ellipse, Line, Defs, LinearGradient, RadialGradient, Stop } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../constants/colors";
import { glyphFor, decorationFor } from "../constants/achievementLook";

const DISC_SHARE   = 0.38;
const BLOOM_SHARE  = 1.8;
const RIM_WIDTH    = 2;
const ARC_WIDTH    = 3;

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
  const center        = size / 2;
  const radius        = size * DISC_SHARE;
  const circumference = 2 * Math.PI * radius;
  const decoration    = state === "locked" ? decorationFor(null) : decorationFor(rarity);
  const bloomSize     = size * BLOOM_SHARE;
  const bloomOffset   = (bloomSize - size) / 2;

  return (
    <View style={{ width: size, height: size }}>
      {glow && state === "lit" && (
        <Svg width={bloomSize} height={bloomSize} style={{ position: "absolute", left: -bloomOffset, top: -bloomOffset }} pointerEvents="none">
          <Defs>
            <RadialGradient id="bloom" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor={accentColor} stopOpacity="0.35" />
              <Stop offset="100%" stopColor={accentColor} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={bloomSize / 2} cy={bloomSize / 2} r={bloomSize / 2} fill="url(#bloom)" />
        </Svg>
      )}

      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="depth" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#000000" stopOpacity="0" />
            <Stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
          </LinearGradient>
        </Defs>

        {state === "lit" && (
          <>
            <Circle cx={center} cy={center} r={radius} fill={accentColor} />
            <Circle cx={center} cy={center} r={radius} fill="url(#depth)" />
            <Ellipse
              cx={center - radius * 0.28}
              cy={center - radius * 0.5}
              rx={radius * 0.5}
              ry={radius * 0.22}
              fill="#ffffff"
              fillOpacity={0.2}
              rotation={-25}
              origin={`${center - radius * 0.28}, ${center - radius * 0.5}`}
            />
            <Circle cx={center} cy={center} r={radius} fill="none" stroke="#ffffff" strokeOpacity={0.9} strokeWidth={RIM_WIDTH} />
          </>
        )}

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

        {decoration.innerRing && (
          <Circle cx={center} cy={center} r={radius * 0.8} fill="none" stroke="#ffffff" strokeOpacity={0.5} strokeWidth={1} />
        )}

        {Array.from({ length: decoration.ticks }).map((_, index) => {
          const angle = (index / decoration.ticks) * 2 * Math.PI;
          const inner = radius + size * 0.05;
          const outer = radius + size * 0.1;
          return (
            <Line
              key={index}
              x1={center + Math.cos(angle) * inner}
              y1={center + Math.sin(angle) * inner}
              x2={center + Math.cos(angle) * outer}
              y2={center + Math.sin(angle) * outer}
              stroke="#ffffff"
              strokeOpacity={0.8}
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          );
        })}

        {decoration.halo && (
          <Circle cx={center} cy={center} r={size * 0.485} fill="none" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={1} />
        )}
      </Svg>

      <View style={styles.glyph} pointerEvents="none">
        <Ionicons name={glyphFor(achievementKey, category)} size={Math.round(size * 0.34)} color={GLYPH_COLOR[state]} />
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
