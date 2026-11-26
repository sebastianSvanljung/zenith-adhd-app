import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Circle, Path, Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import Glyph from "./Glyph";
import { popupCardColor } from "./PopupCard";
import { tintOnto } from "../utils/tintOnto";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { SKILLS } from "../constants/skills";
import { NEURAL_CLOCK_ROWS } from "../constants/neural";

// The drawing at the top of each step of the tour: one per step, each a different shape.
// None of them move. They are pictures of what the words say, so a screen reader skips them.

const DIAL_RADIUS = 33;
const DIAL_CENTRE = 42;

/** @param {{ name: string, size?: number, color: string, accent: string }} props */
function Tile({ name, size = 44, color, accent }) {
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: tintOnto(popupCardColor(accent), color, 0.14) }]}>
      <Glyph name={name} size={Math.round(size * 0.62)} color={color} />
    </View>
  );
}

/** @param {{ accent: string, children: React.ReactNode }} props */
function Stage({ accent, children }) {
  return (
    <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.glow} pointerEvents="none">
        <Svg width={220} height={120}>
          <Defs>
            <RadialGradient id="tourGlow" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={accent} stopOpacity={0.22} />
              <Stop offset="1" stopColor={accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#tourGlow)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}

/** The loop of the whole app: pick, run, finish. */
export function LoopArt({ accent }) {
  return (
    <Stage accent={accent}>
      <View style={styles.loop}>
        {[["task", "Pick"], ["run", "Run"], ["done", "Finish"]].map(([name, label], index) => (
          <React.Fragment key={name}>
            {index > 0 && <View style={styles.link} />}
            <View style={styles.loopCell}>
              <Tile name={name} size={48} color={accent} accent={accent} />
              <Text style={styles.loopLabel} maxFontSizeMultiplier={1.2}>{label}</Text>
            </View>
          </React.Fragment>
        ))}
      </View>
    </Stage>
  );
}

/** One start button, small on purpose: the real form is ringed beside it. */
export function StartArt({ accent }) {
  return (
    <Stage accent={accent}>
      <Tile name="start" size={60} color={accent} accent={accent} />
    </Stage>
  );
}

/** The twelve skills in their own colours, a preview of the picker. */
export function SkillsArt({ accent }) {
  return (
    <View style={styles.skills} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {SKILLS.map(skillName => (
        <Tile key={skillName} name={skillName} size={40} color={SKILL_COLORS[skillName.toUpperCase()]} accent={accent} />
      ))}
    </View>
  );
}

/** The point on the dial for an hour of the day, midnight at the top. */
export function dialPoint(hour, radius = DIAL_RADIUS) {
  const angle = (hour / 24) * 2 * Math.PI - Math.PI / 2;
  return [DIAL_CENTRE + radius * Math.cos(angle), DIAL_CENTRE + radius * Math.sin(angle)];
}

function arcBetween(fromHour, toHour) {
  const [startX, startY] = dialPoint(fromHour);
  const [endX, endY] = dialPoint(toHour);
  return `M${startX.toFixed(1)} ${startY.toFixed(1)}A${DIAL_RADIUS} ${DIAL_RADIUS} 0 0 1 ${endX.toFixed(1)} ${endY.toFixed(1)}`;
}

/** A 24 hour dial with the three clock windows, and a dot for the hour it is now. */
export function DialArt({ accent, hour, size = 84 }) {
  const [nowX, nowY] = dialPoint(hour);
  return (
    <Stage accent={accent}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} viewBox="0 0 84 84">
          <Circle cx={DIAL_CENTRE} cy={DIAL_CENTRE} r={DIAL_RADIUS} stroke="rgba(255,255,255,0.16)" strokeWidth={7} fill="none" />
          {NEURAL_CLOCK_ROWS.map(row => (
            <Path key={row.name} d={arcBetween(row.fromHour, row.toHour)} stroke={row.color} strokeWidth={7} fill="none" />
          ))}
          <Circle cx={nowX} cy={nowY} r={4.2} fill={COLORS.white} stroke={popupCardColor(accent)} strokeWidth={2} />
        </Svg>
        <View style={styles.dialCentre} pointerEvents="none">
          <Glyph name="sky" size={Math.round(size * 0.31)} color={accent} />
        </View>
      </View>
    </Stage>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: "center", justifyContent: "center", minHeight: 64 },
  glow:  { position: "absolute" },
  tile:  { borderRadius: 12, alignItems: "center", justifyContent: "center" },

  loop:      { flexDirection: "row", alignItems: "flex-start" },
  loopCell:  { width: 64, alignItems: "center", gap: 6 },
  loopLabel: { color: COLORS.textSoft, fontSize: 12, fontFamily: FONTS.mono },
  link:      { width: 28, marginTop: 23, borderTopWidth: 2, borderStyle: "dotted", borderColor: "rgba(255,255,255,0.4)" },

  skills: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6, alignSelf: "center", maxWidth: 270 },

  dialCentre: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
