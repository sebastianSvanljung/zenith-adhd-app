import React, { useRef, useState, useEffect } from "react";
import { View, Animated, Easing, PanResponder, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { HOME_SURFACE } from "../constants/layout";

const TRACK_HEIGHT    = 40;
const ICON_RESERVED   = 26; // left margin reserved for the timer glyph
const TICK_WIDTH      = 2;
const TICK_HEIGHT     = 16;
const LINE_HEIGHT     = 4;
const INDICATOR_WIDTH  = 4;
const INDICATOR_HEIGHT = 32;

// A ruler scrubber: tap anywhere to jump straight to the nearest stop, or drag
// to scrub. The stops are laid out ascending left to right, so a drag right
// always increases the previewed duration and left always decreases it — that
// comes for free from the layout, not extra logic.
//
// Three things move together on every crossing, during the drag itself (not
// just on release), so each stop reads as a physical detent rather than a
// flat value flip: the indicator bar springs to the new tick, the colored fill
// behind it catches up, and the value label gives a small pop — plus a tick of
// selection haptics, the same Haptics.selectionAsync() this app already uses
// for stepping through chip choices (see ScheduleFocusSessionScreen.js). The
// three animations are skipped under Reduce Motion, same convention as every
// other animated component here (see useReducedMotion.js) — the haptic still
// fires, since Reduce Motion is a visual-motion setting, not a touch one.
//
// The PanResponder handlers are created once (useRef, no deps) and reused for
// the component's whole lifetime, so they never read render-scoped variables
// directly — everything they need comes from refs reassigned on every render.
//
// onDragStateChange(true) fires when a finger lands on the ruler and
// onDragStateChange(false) when it lifts or the system takes the touch away. The
// screen uses it to lock its own scrolling for the length of the drag: refusing to
// give up the touch only works on the JavaScript side, while a scroll view
// underneath also scrolls natively and starts as soon as a finger drifts up or down,
// which a fast left-right swipe always does a little.
export default function DurationSlider({ stops, value, onChange, color, onDragStateChange }) {
  const reduceMotion = useReducedMotion();

  const [trackWidth, setTrackWidth] = useState(0);
  const [previewIndex, setPreviewIndex] = useState(() =>
    Math.max(0, stops.findIndex(stop => stop.mins === value)),
  );

  const trackWidthRef   = useRef(0);
  const stopsRef        = useRef(stops);
  const onChangeRef     = useRef(onChange);
  const reduceMotionRef = useRef(reduceMotion);
  const draggingRef     = useRef(false);
  const previewIndexRef = useRef(previewIndex);
  const onDragStateChangeRef = useRef(onDragStateChange);

  trackWidthRef.current   = trackWidth;
  stopsRef.current        = stops;
  onChangeRef.current     = onChange;
  reduceMotionRef.current = reduceMotion;
  onDragStateChangeRef.current = onDragStateChange;

  const reportDragState = (isDragging) => onDragStateChangeRef.current?.(isDragging);

  // If the ruler disappears mid-drag (a session starting replaces the form), the
  // screen must not be left locked.
  useEffect(() => () => {
    if (draggingRef.current) reportDragState(false);
  }, []);

  const indicatorX  = useRef(new Animated.Value(0)).current;
  const fillWidth   = useRef(new Animated.Value(0)).current;
  const labelScale  = useRef(new Animated.Value(1)).current;

  const usableWidthFor = (width) => Math.max(0, width - ICON_RESERVED);
  const stepWidthFor    = (width) => (stopsRef.current.length > 1 ? usableWidthFor(width) / (stopsRef.current.length - 1) : 0);
  const xForIndex       = (index, width) => ICON_RESERVED + index * stepWidthFor(width);

  const indexForX = (x) => {
    const width = trackWidthRef.current;
    const step  = stepWidthFor(width);
    if (step === 0) return 0;
    const offsetX = Math.max(0, Math.min(usableWidthFor(width), x - ICON_RESERVED));
    return Math.max(0, Math.min(stopsRef.current.length - 1, Math.round(offsetX / step)));
  };

  // Springs the indicator and fill to `index`'s position and pops the value
  // label — the one coordinated "this is a real detent" moment, played every
  // time the previewed stop actually changes.
  const snapTo = (index) => {
    const x = xForIndex(index, trackWidthRef.current);
    if (reduceMotionRef.current) {
      indicatorX.setValue(x);
      fillWidth.setValue(x - ICON_RESERVED);
    } else {
      Animated.spring(indicatorX, { toValue: x, useNativeDriver: true, speed: 20, bounciness: 8 }).start();
      Animated.timing(fillWidth, {
        toValue: x - ICON_RESERVED, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: false,
      }).start();
      Animated.sequence([
        Animated.spring(labelScale, { toValue: 1.12, useNativeDriver: true, speed: 40, bounciness: 10 }),
        Animated.spring(labelScale, { toValue: 1,    useNativeDriver: true, speed: 20, bounciness: 6  }),
      ]).start();
    }
    Haptics.selectionAsync();
  };

  // Moves the live preview to whatever stop is nearest the given track x — used
  // by both the initial touch and every move, so a tap (grant, then an
  // immediate release with no move events) still lands on the right stop. Snaps
  // (with the sound) on every crossing during the drag itself, not just on release.
  const previewAtX = (x) => {
    const index = indexForX(x);
    if (index !== previewIndexRef.current) {
      previewIndexRef.current = index;
      setPreviewIndex(index);
      snapTo(index);
    }
  };

  const commitIndex = (rawIndex) => {
    const index = Math.max(0, Math.min(stopsRef.current.length - 1, rawIndex));
    if (index !== previewIndexRef.current) snapTo(index);
    previewIndexRef.current = index;
    setPreviewIndex(index);
    onChangeRef.current(stopsRef.current[index].mins);
  };

  const finishDrag = () => {
    draggingRef.current = false;
    reportDragState(false);
    commitIndex(previewIndexRef.current);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder:  () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        draggingRef.current = true;
        reportDragState(true);
        previewAtX(evt.nativeEvent.locationX);
      },
      onPanResponderMove: (evt) => {
        previewAtX(evt.nativeEvent.locationX);
      },
      onPanResponderRelease:   finishDrag,
      onPanResponderTerminate: finishDrag,
    }),
  ).current;

  // Positions the indicator/fill once the track is first measured, and again
  // whenever `value` changes from outside (e.g. MissionForm restoring the
  // last-used duration after this component has already mounted) — silently,
  // no spring and no click, since that's a sync, not something the user did.
  useEffect(() => {
    if (draggingRef.current || trackWidth === 0) return;
    const index = stops.findIndex(stop => stop.mins === value);
    if (index === -1) return;
    previewIndexRef.current = index;
    setPreviewIndex(index);
    const x = xForIndex(index, trackWidth);
    indicatorX.setValue(x);
    fillWidth.setValue(x - ICON_RESERVED);
  }, [value, trackWidth, stops, indicatorX, fillWidth]);

  const activeStop = stops[previewIndex] ?? stops[0];

  return (
    <View style={styles.wrap}>
      <Animated.Text style={[styles.valueLabel, { transform: [{ scale: labelScale }] }]}>
        {activeStop.label}
      </Animated.Text>

      <View
        style={styles.track}
        onLayout={(evt) => setTrackWidth(evt.nativeEvent.layout.width)}
        {...panResponder.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Session duration"
        accessibilityValue={{ min: 0, max: stops.length - 1, now: previewIndex, text: activeStop.label }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(evt) => {
          if (evt.nativeEvent.actionName === "increment") commitIndex(previewIndexRef.current + 1);
          if (evt.nativeEvent.actionName === "decrement") commitIndex(previewIndexRef.current - 1);
        }}
      >
        <Ionicons name="timer-outline" size={16} color={COLORS.textSoft} style={styles.icon} pointerEvents="none" />

        <View style={styles.trackLine} pointerEvents="none" />
        <Animated.View
          pointerEvents="none"
          style={[styles.trackFill, { backgroundColor: color, width: fillWidth, left: ICON_RESERVED }]}
        />

        {trackWidth > 0 && stops.map((stop, index) => (
          <View
            key={stop.mins}
            pointerEvents="none"
            style={[styles.tick, { left: xForIndex(index, trackWidth) - TICK_WIDTH / 2 }]}
          />
        ))}

        {trackWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[styles.indicator, { borderColor: color, shadowColor: color, transform: [{ translateX: indicatorX }] }]}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  valueLabel: {
    color:         COLORS.white,
    fontFamily:    FONTS.monoBold,
    fontSize:      20,
    fontWeight:    "700",
    letterSpacing: 1,
    textAlign:     "center",
    textTransform: "uppercase",
  },
  track: {
    height:         TRACK_HEIGHT,
    position:       "relative",
    justifyContent: "center",
  },
  icon: {
    position: "absolute",
    left:     2,
    top:      (TRACK_HEIGHT - 16) / 2,
  },
  trackLine: {
    height:          LINE_HEIGHT,
    marginLeft:      ICON_RESERVED,
    borderRadius:    LINE_HEIGHT / 2,
    backgroundColor: HOME_SURFACE.seat,
  },
  trackFill: {
    position:     "absolute",
    height:       LINE_HEIGHT,
    top:          (TRACK_HEIGHT - LINE_HEIGHT) / 2,
    borderRadius: LINE_HEIGHT / 2,
  },
  tick: {
    position:        "absolute",
    top:              (TRACK_HEIGHT - TICK_HEIGHT) / 2,
    width:            TICK_WIDTH,
    height:           TICK_HEIGHT,
    borderRadius:     TICK_WIDTH / 2,
    backgroundColor:  "rgba(255,255,255,0.55)",
  },
  indicator: {
    position:        "absolute",
    top:              (TRACK_HEIGHT - INDICATOR_HEIGHT) / 2,
    left:             -INDICATOR_WIDTH / 2,
    width:            INDICATOR_WIDTH,
    height:           INDICATOR_HEIGHT,
    borderRadius:     INDICATOR_WIDTH / 2,
    borderWidth:      1,
    backgroundColor:  "#0b0e14",
    shadowOpacity:    0.7,
    shadowRadius:     6,
    shadowOffset:     { width: 0, height: 0 },
    elevation:        4,
  },
});
