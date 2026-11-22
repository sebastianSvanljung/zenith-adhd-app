import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { sparkAngles, sparkPattern } from "../utils/sparkAngles";

const SPARK_SHAPES = {
  dot:    { width: 6, height: 6, radius: 3 },
  streak: { width: 4, height: 12, radius: 2 },
  shard:  { width: 3, height: 12, radius: 1 },
};

function SparkWave({ wave, color, goldColor, startAfterMs, durationMs }) {
  const progress = useRef(new Animated.Value(0)).current;
  const pattern  = sparkPattern(wave.pattern);
  const shape    = SPARK_SHAPES[pattern.shape];
  const angles   = sparkAngles(wave.pattern, wave.count, wave.offsetDegrees ?? 0);

  useEffect(() => {
    const burst = Animated.timing(progress, {
      toValue: 1, delay: startAfterMs + wave.at, duration: durationMs,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    burst.start();
    return () => burst.stop();
  }, []);

  const opacity = progress.interpolate({ inputRange: [0, 0.001, 0.6, 1], outputRange: [0, 1, 1, 0] });
  const scale   = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] });

  return angles.map((degrees, index) => {
    const radians = (degrees * Math.PI) / 180;
    const travelX = Math.sin(radians) * wave.distance;
    const travelY = -Math.cos(radians) * wave.distance;
    const sparkColor = goldColor && index % 2 === 1 ? goldColor : color;

    return (
      <Animated.View
        key={index}
        style={{
          position:        "absolute",
          width:           shape.width,
          height:          shape.height,
          borderRadius:    shape.radius,
          backgroundColor: sparkColor,
          opacity,
          transform: [
            { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, travelX] }) },
            { translateY: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, travelY * 0.5 + pattern.gravity * 0.25, travelY + pattern.gravity] }) },
            { rotate: `${shape.height > shape.width ? degrees : 0}deg` },
            { scale },
          ],
        }}
      />
    );
  });
}

/**
 * Bursts of sparks from the middle of whatever contains it. Each wave is
 * { count, distance, pattern, at, offsetDegrees? }; `goldColor` makes every other
 * spark gold. Position and fade only, so it all runs on the native thread.
 *
 * @param {{ waves: { count: number, distance: number, pattern: string, at: number, offsetDegrees?: number }[], color: string, goldColor?: string | null, startAfterMs: number, durationMs?: number }} props
 */
export default function RankSparks({ waves, color, goldColor = null, startAfterMs, durationMs = 700 }) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {waves.map((wave, index) => (
        <SparkWave key={index} wave={wave} color={color} goldColor={goldColor} startAfterMs={startAfterMs} durationMs={durationMs} />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
});
