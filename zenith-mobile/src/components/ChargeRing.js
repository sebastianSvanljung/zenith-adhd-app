import React from "react";
import { Animated } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { COLORS } from "../constants/colors";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RING_RADIUS_SHARE = 0.52;
const SVG_SHARE         = 1.12;
const STROKE_WIDTH      = 3;

/**
 * The ring that fills round the disc while a level is closing. `charge` runs from
 * 0 to 1 and must not use the native driver, because an SVG stroke offset cannot.
 *
 * @param {{ footprint: number, color: string, charge: Animated.Value }} props
 */
export default function ChargeRing({ footprint, color, charge }) {
  const size          = footprint * SVG_SHARE;
  const radius        = footprint * RING_RADIUS_SHARE;
  const circumference = 2 * Math.PI * radius;
  const dashOffset    = charge.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] });

  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={COLORS.white} strokeOpacity={0.14} strokeWidth={STROKE_WIDTH} />
      <AnimatedCircle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={STROKE_WIDTH}
        strokeLinecap="round"
        strokeDasharray={[circumference, circumference]}
        strokeDashoffset={dashOffset}
        rotation={-90}
        origin={`${size / 2}, ${size / 2}`}
      />
    </Svg>
  );
}
