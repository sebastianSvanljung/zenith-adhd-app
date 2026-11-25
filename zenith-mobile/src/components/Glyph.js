import React from "react";
import Svg, { Path, Circle } from "react-native-svg";
import { GLYPHS } from "../constants/glyphs";

// Under this size a 24-unit stroke gets thin and the little detail marks turn to noise,
// so the stroke gets heavier and the detail layer is dropped.
const SMALL_BELOW = 16;
const STROKE = { regular: 1.75, small: 2 };
const SOFT_FILL = { regular: 0.22, small: 0.3 };

/**
 * One glyph from constants/glyphs.js, drawn in a single colour: the line is the colour and
 * every closed shape is also filled with the same colour, softly.
 *
 * @param {{ name: string, size?: number, color: string, style?: import("react-native").StyleProp<import("react-native").ViewStyle> }} props
 */
export default function Glyph({ name, size = 24, color, style }) {
  const shapes = GLYPHS[name];
  if (!shapes) return null;

  const isSmall     = size < SMALL_BELOW;
  const strokeWidth = isSmall ? STROKE.small : STROKE.regular;
  const softFill    = isSmall ? SOFT_FILL.small : SOFT_FILL.regular;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={style} pointerEvents="none">
      {shapes.filter(shape => !(isSmall && shape.x)).map((shape, index) => {
        const filled = Boolean(shape.f || shape.fo || shape.s);
        const props = {
          stroke:          shape.fo || shape.s ? "none" : color,
          strokeWidth:     shape.w ?? strokeWidth,
          strokeLinecap:   /** @type {"round"} */ ("round"),
          strokeLinejoin:  /** @type {"round"} */ ("round"),
          fill:            filled ? color : "none",
          fillOpacity:     shape.s ? 1 : filled ? softFill : 0,
          opacity:         shape.o,
        };
        return shape.c
          ? <Circle key={index} cx={shape.c[0]} cy={shape.c[1]} r={shape.c[2]} {...props} />
          : <Path key={index} d={shape.p} {...props} />;
      })}
    </Svg>
  );
}
