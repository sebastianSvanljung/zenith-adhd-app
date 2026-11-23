import React from "react";
import { View, StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Defs, RadialGradient, Stop, Rect } from "react-native-svg";

// The soft bands of colour from the app icon's sky. Positions and sizes are fractions of
// the window, so nothing clips on a small phone and an iPad scales instead of clustering
// in a corner. The teal in the icon is where the green and blue bands overlap.
export const AURORA_BANDS = [
  { id: "purple",     color: "#574b90", x: 0.08, y: 0.20, width: 0.95, height: 0.16, tilt: -6,  peak: 0.45 },
  { id: "green",      color: "#54ab9b", x: 0.14, y: 0.36, width: 1.05, height: 0.19, tilt: -4,  peak: 0.55 },
  { id: "blue",       color: "#5b9eb5", x: 0.80, y: 0.24, width: 1.00, height: 0.20, tilt: -14, peak: 0.55 },
  { id: "periwinkle", color: "#5d6bb4", x: 0.98, y: 0.38, width: 0.80, height: 0.18, tilt: -10, peak: 0.45 },
];

const MID_STOP_SHARE = 0.55;

/**
 * @param {{ visibility?: number }} props  0 to 1, how much of the aurora is up right now
 */
export default function AuroraBands({ visibility = 1 }) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  if (visibility <= 0) return null;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: visibility }]} testID="aurora-bands">
      {AURORA_BANDS.map(band => {
        const bandWidth  = band.width * windowWidth;
        const bandHeight = band.height * windowHeight;
        return (
          <View
            key={band.id}
            style={{
              position:  "absolute",
              left:      band.x * windowWidth - bandWidth / 2,
              top:       band.y * windowHeight - bandHeight / 2,
              width:     bandWidth,
              height:    bandHeight,
              transform: [{ rotate: `${band.tilt}deg` }],
            }}
          >
            <Svg style={StyleSheet.absoluteFill}>
              <Defs>
                <RadialGradient id={`aurora-${band.id}`} cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0"            stopColor={band.color} stopOpacity={band.peak} />
                  <Stop offset={MID_STOP_SHARE} stopColor={band.color} stopOpacity={band.peak * MID_STOP_SHARE} />
                  <Stop offset="1"            stopColor={band.color} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill={`url(#aurora-${band.id})`} />
            </Svg>
          </View>
        );
      })}
    </View>
  );
}
