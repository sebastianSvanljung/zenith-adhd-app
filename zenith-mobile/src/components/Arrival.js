import React, { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import { useReducedMotion } from "../hooks/useReducedMotion";

// Fades its children in while they rise a few points into place. The reward
// screen is built from these, each starting a beat after the one before, so it
// builds in a visible order instead of everything appearing at once. Only
// opacity and a vertical offset animate, both on the native thread.
//
// play    - nothing happens until this is true. The children are already laid out
//           at their final size (just invisible), so starting later never moves
//           anything around them.
// instant - jump straight to the end, for Skip. Reduce Motion does the same.
/**
 * @param {{
 *   play?: boolean,
 *   instant?: boolean,
 *   delay?: number,
 *   rise?: number,
 *   duration?: number,
 *   style?: import("react-native").StyleProp<import("react-native").ViewStyle>,
 *   children?: React.ReactNode,
 * }} props
 */
export default function Arrival({
  play = true, instant = false, delay = 0, rise = 8, duration = 320, style, children,
}) {
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;

  // reduceMotion is a dependency because the hook starts out false and only a
  // moment later reports the real setting. Without it, someone with Reduce
  // Motion on would see the first animation start before the setting arrived.
  useEffect(() => {
    if (!play) return;
    if (reduceMotion || instant) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue:         1,
      duration,
      delay,
      easing:          Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [play, instant, reduceMotion]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] });

  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
