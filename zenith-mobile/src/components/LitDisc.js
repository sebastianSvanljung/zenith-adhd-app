import React from "react";
import { View, StyleSheet } from "react-native";
import Svg, { Circle, Ellipse, Rect, Defs, ClipPath, LinearGradient, RadialGradient, Stop } from "react-native-svg";
import DiscDecoration, { DISC_SHARE } from "./DiscDecoration";
import { COLORS } from "../constants/colors";

const BLOOM_SHARE = 1.8;
const RIM_WIDTH   = 2;
const NO_DECORATION = { innerRing: false, ticks: 0, halo: false };

/**
 * The pale diagonal stripe across a disc, on its own so it can be faded in. Draws
 * inside an <Svg> that is `size` wide.
 */
export function SheenStripeArt({ size }) {
  const center = size / 2;
  const radius = size * DISC_SHARE;

  return (
    <>
      <Defs>
        <ClipPath id="stripeClip">
          <Circle cx={center} cy={center} r={radius} />
        </ClipPath>
      </Defs>
      <Rect
        x={center - size * 0.11}
        y={center - size / 2}
        width={size * 0.22}
        height={size}
        fill={COLORS.white}
        fillOpacity={0.14}
        rotation={35}
        origin={`${center}, ${center}`}
        clipPath="url(#stripeClip)"
      />
    </>
  );
}

/**
 * A filled disc with a white rim and a soft highlight, the shape shared by the
 * achievement medallions and the celebration cards. `children` sit in the middle
 * (a number, a glyph or a skill icon). `size` is the whole footprint, decoration
 * included, and the disc itself is DISC_SHARE of it.
 *
 * @param {{
 *   size: number,
 *   color: string,
 *   decoration?: import("./DiscDecoration").Decoration,
 *   glow?: boolean,
 *   rimColor?: string,
 *   sheenStripe?: boolean,
 *   children?: React.ReactNode,
 * }} props
 */
export default function LitDisc({ size, color, decoration = NO_DECORATION, glow = false, rimColor = COLORS.white, sheenStripe = false, children = null }) {
  const center      = size / 2;
  const radius      = size * DISC_SHARE;
  const bloomSize   = size * BLOOM_SHARE;
  const bloomOffset = (bloomSize - size) / 2;

  return (
    <View style={{ width: size, height: size }}>
      {glow && (
        <Svg width={bloomSize} height={bloomSize} style={{ position: "absolute", left: -bloomOffset, top: -bloomOffset }} pointerEvents="none">
          <Defs>
            <RadialGradient id="bloom" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor={color} stopOpacity="0.35" />
              <Stop offset="100%" stopColor={color} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={bloomSize / 2} cy={bloomSize / 2} r={bloomSize / 2} fill="url(#bloom)" />
        </Svg>
      )}

      <Svg width={size} height={size}>
        <Defs>
          <ClipPath id="discClip">
            <Circle cx={center} cy={center} r={radius} />
          </ClipPath>
          <LinearGradient id="depth" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#000000" stopOpacity="0" />
            <Stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
          </LinearGradient>
        </Defs>

        <Circle cx={center} cy={center} r={radius} fill={color} />
        <Circle cx={center} cy={center} r={radius} fill="url(#depth)" />
        <Ellipse
          cx={center - radius * 0.28}
          cy={center - radius * 0.5}
          rx={radius * 0.5}
          ry={radius * 0.22}
          fill={COLORS.white}
          fillOpacity={0.2}
          rotation={-25}
          origin={`${center - radius * 0.28}, ${center - radius * 0.5}`}
        />
        {sheenStripe && (
          <Rect
            x={center - size * 0.11}
            y={center - size / 2}
            width={size * 0.22}
            height={size}
            fill={COLORS.white}
            fillOpacity={0.14}
            rotation={35}
            origin={`${center}, ${center}`}
            clipPath="url(#discClip)"
          />
        )}
        <Circle cx={center} cy={center} r={radius} fill="none" stroke={rimColor} strokeOpacity={0.9} strokeWidth={RIM_WIDTH} />

        <DiscDecoration size={size} decoration={decoration} />
      </Svg>

      <View style={styles.content} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    position:       "absolute",
    top:            0,
    right:          0,
    bottom:         0,
    left:           0,
    alignItems:     "center",
    justifyContent: "center",
  },
});
