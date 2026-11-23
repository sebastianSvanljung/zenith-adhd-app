import React, { useEffect, useRef, useState, useMemo } from "react";
import { View, StyleSheet, Animated, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import AuroraBands from "./AuroraBands";

// ── Helpers ───────────────────────────────────────────────────────────────────
function getMinuteOfDay() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function clamp01(value) { return Math.max(0, Math.min(1, value)); }
function lerpNum(start, end, progress) { return start + (end - start) * progress; }

// The sun's top edge is never allowed above this line, regardless of where its
// arc would otherwise place it. Nothing paints over the status bar strip — no
// SafeAreaProvider is set up in this app to ask each device for its exact inset —
// so without this, part of the arc lands somewhere content never covers and the
// raw disc, plus the darkening scrim meant only to be seen through something else,
// shows through directly. A fixed floor generous enough to clear even a Dynamic
// Island is simpler than wiring up real per-device insets for this. The moon sits
// partly off the top of the screen on purpose and keeps that look.
const MIN_DISC_TOP = 70;

function hexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function lerpColor(hexA, hexB, progress) {
  const [red1, green1, blue1] = hexToRgb(hexA);
  const [red2, green2, blue2] = hexToRgb(hexB);
  const red   = Math.round(red1   + (red2   - red1)   * progress);
  const green = Math.round(green1 + (green2 - green1) * progress);
  const blue  = Math.round(blue1  + (blue2  - blue1)  * progress);
  return `#${red.toString(16).padStart(2, "0")}${green.toString(16).padStart(2, "0")}${blue.toString(16).padStart(2, "0")}`;
}

// ── Phase for star visibility (discrete) ──────────────────────────────────────
function getSolarPhase(hour) {
  if (hour >= 6  && hour < 9)  return "morning";
  if (hour >= 9  && hour < 12) return "day";
  if (hour >= 12 && hour < 17) return "noon";
  if (hour >= 17 && hour < 20) return "evening";
  if (hour >= 20 && hour < 22) return "sunset";
  return "night";
}

// ── Sky keyframes: [minuteOfDay, phaseName] ───────────────────────────────────
// Sky colors and sun position interpolate continuously between adjacent keyframes.
// One tick per minute means each step is imperceptible — no visible jumps.
/** @type {Array<[number, string]>} */
const PHASE_KEYFRAMES = [
  [0,    "night"],
  [360,  "morning"],   // 6:00 AM
  [540,  "day"],       // 9:00 AM
  [720,  "noon"],      // 12:00 PM
  [1020, "evening"],   // 5:00 PM
  [1200, "sunset"],    // 8:00 PM
  [1320, "night"],     // 10:00 PM
  [1440, "night"],     // midnight wrap
];

function getFrameProgress() {
  const currentMinute = getMinuteOfDay();
  for (let index = 0; index < PHASE_KEYFRAMES.length - 1; index++) {
    const [fromMinute, fromPhase] = PHASE_KEYFRAMES[index];
    const [toMinute,   toPhase]   = PHASE_KEYFRAMES[index + 1];
    if (currentMinute >= fromMinute && currentMinute < toMinute) {
      const progress = (currentMinute - fromMinute) / (toMinute - fromMinute);
      return { fromPhase, toPhase, progress };
    }
  }
  return { fromPhase: "night", toPhase: "night", progress: 0 };
}

/** @returns {[string, string]} */
function getInterpolatedSky(palette) {
  const { fromPhase, toPhase, progress } = getFrameProgress();
  const fromColors = palette[fromPhase];
  const toColors   = palette[toPhase];
  return [
    lerpColor(fromColors[0], toColors[0], progress),
    lerpColor(fromColors[1], toColors[1], progress),
  ];
}

// Sun fades in 5:30–6:00 AM, fades out 8:00–8:30 PM
// Moon fades out 5:00–5:30 AM, fades in 8:30–9:00 PM
// The two never overlap — no simultaneous circles in the sky.
// Capped below full opacity (rather than 1) so midday sun doesn't overpower
// content on top of it, on every theme equally since this isn't theme-specific.
const SUN_MAX_OPACITY = 0.85;
function getSunOpacity() {
  const mins = getMinuteOfDay();
  if (mins >= 330 && mins < 360)   return clamp01((mins - 330) / 30) * SUN_MAX_OPACITY;
  if (mins >= 1200 && mins < 1230) return clamp01((1230 - mins) / 30) * SUN_MAX_OPACITY;
  if (mins >= 360 && mins < 1200)  return SUN_MAX_OPACITY;
  return 0;
}

function getMoonOpacity() {
  const mins = getMinuteOfDay();
  if (mins >= 1230 && mins < 1260) return clamp01((mins - 1230) / 30);
  if (mins >= 300  && mins < 330)  return clamp01((330 - mins) / 30);
  if (mins >= 1260 || mins < 300)  return 1;
  return 0;
}

// Interpolate sun position and size so it arcs across the sky in real time
function getInterpolatedSunCfg() {
  const { fromPhase, toPhase, progress } = getFrameProgress();
  const fromConfig = SUN_CONFIG[fromPhase];
  const toConfig   = SUN_CONFIG[toPhase];
  if (!fromConfig && !toConfig) return null;
  if (!fromConfig) return toConfig;
  if (!toConfig)   return fromConfig;
  return {
    sizeFraction:      lerpNum(fromConfig.sizeFraction,      toConfig.sizeFraction,      progress),
    topFraction:       lerpNum(fromConfig.topF,               toConfig.topF,               progress),
    leftFraction:      lerpNum(fromConfig.leftF,              toConfig.leftF,              progress),
    color:             lerpColor(fromConfig.color, toConfig.color, progress),
    shadow:            fromConfig.shadow,
    shadowRadiusRatio: lerpNum(fromConfig.shadowRadiusRatio, toConfig.shadowRadiusRatio, progress),
  };
}

// ── Default sky palette (Aurora) ──────────────────────────────────────────────
// Dawn, dusk and night are the app icon's own sky: night is the icon's indigo, top
// and bottom, and twilight walks through its periwinkle and purple. Day and noon stay
// the electric blue they have always been.
const SKY_DEFAULT = {
  morning: ["#1a1340", "#8084c8"],
  day:     ["#003264", "#0072ff"],
  noon:    ["#001f3f", "#0074d9"],
  evening: ["#1c1048", "#6c56b6"],
  sunset:  ["#130a32", "#4d2c88"],
  night:   ["#130a30", "#35176c"],
};

// ── Theme sky overrides ───────────────────────────────────────────────────────
// Every theme's 6 phases are derived from that theme's own accent hue, mapped
// onto the exact lightness/saturation curve measured from SKY_DEFAULT above
// (top stop: low-saturation, always dark; bottom stop: the real day/night
// swing). Previously each theme was hand-picked independently, which left
// most of them far flatter across the day/night cycle than the free default
// theme — a paid theme looked less alive than what everyone gets for free.
// This gives every theme identical day/night contrast to default, just in
// its own color.
const THEME_SKY_OVERRIDES = {
  cobalt: {
    morning: ["#272f3b", "#9fc2fa"],
    // day/noon deepened from the generated curve — at the generated values this
    // theme was nearly identical to SKY_DEFAULT's own day/noon blue (same hue,
    // same lightness), so paying for Cobalt bought nothing free didn't already
    // give you. Pushed darker/more saturated to read as a distinct deep blue.
    day:     ["#152032", "#0052d6"],
    noon:    ["#0c121d", "#0046b8"],
    evening: ["#090c11", "#3176e8"],
    sunset:  ["#050609", "#2f7af4"],
    night:   ["#050609", "#101929"],
  },
  amber: {
    morning: ["#3b3327", "#fad89f"],
    day:     ["#3c3528", "#f29d0d"],
    noon:    ["#262119", "#ce850b"],
    evening: ["#110e09", "#e8a431"],
    sunset:  ["#090705", "#f4ab2f"],
    night:   ["#090705", "#292010"],
  },
  crimson: {
    morning: ["#3b2727", "#fa9f9f"],
    day:     ["#3c2828", "#f20d0d"],
    noon:    ["#261919", "#ce0b0b"],
    evening: ["#110909", "#e83131"],
    sunset:  ["#090505", "#f42f2f"],
    night:   ["#090505", "#291010"],
  },
  violet: {
    morning: ["#31273b", "#ce9ffa"],
    day:     ["#32283c", "#820df2"],
    noon:    ["#201926", "#6f0bce"],
    evening: ["#0d0911", "#8f31e8"],
    sunset:  ["#070509", "#942ff4"],
    // night's light stop was only 14 degrees of hue from SKY_DEFAULT's own
    // (also-violet, post-rebrand) night sky at nearly the same saturation and
    // lightness — nudged further toward magenta so it doesn't read as "the
    // same violet you already get for free."
    night:   ["#070509", "#240b2d"],
  },
  jade: {
    morning: ["#273b34", "#9ffad9"],
    day:     ["#283c35", "#0df29f"],
    noon:    ["#192621", "#0bce87"],
    evening: ["#09110e", "#31e8a5"],
    sunset:  ["#050907", "#2ff4ac"],
    night:   ["#050907", "#102920"],
  },
  neon: {
    morning: ["#3b2730", "#fa9fc9"],
    day:     ["#3c2831", "#f20d76"],
    noon:    ["#26191f", "#ce0b64"],
    evening: ["#11090d", "#e83185"],
    sunset:  ["#090507", "#f42f89"],
    night:   ["#090507", "#29101b"],
  },
  arctic: {
    morning: ["#27353b", "#9fdefa"],
    day:     ["#28363c", "#0dacf2"],
    noon:    ["#192226", "#0b92ce"],
    evening: ["#090f11", "#31b0e8"],
    sunset:  ["#050809", "#2fb8f4"],
    night:   ["#050809", "#102229"],
  },
  solar: {
    morning: ["#3b2f27", "#fac49f"],
    day:     ["#3c3028", "#f26b0d"],
    noon:    ["#261e19", "#ce5b0b"],
    evening: ["#110c09", "#e87c31"],
    sunset:  ["#090705", "#f4802f"],
    night:   ["#090705", "#291a10"],
  },
  nebula: {
    morning: ["#38273b", "#ee9ffa"],
    day:     ["#39283c", "#d40df2"],
    noon:    ["#241926", "#b50bce"],
    // evening's hue was within 1 degree of SKY_DEFAULT's own (post-rebrand)
    // evening magenta at the same lightness — same color, just brighter, not
    // actually distinct. Pushed hotter/more saturated magenta instead.
    evening: ["#180c17", "#f434e4"],
    sunset:  ["#080509", "#da2ff4"],
    night:   ["#080509", "#261029"],
  },
  obsidian: {
    morning: ["#27293b", "#9fa7fa"],
    day:     ["#282a3c", "#0d22f2"],
    noon:    ["#191a26", "#0b1dce"],
    evening: ["#090a11", "#3142e8"],
    sunset:  ["#050509", "#2f41f4"],
    night:   ["#050509", "#101229"],
  },
  ember: {
    morning: ["#3b3027", "#fac89f"],
    day:     ["#3c3128", "#f2740d"],
    noon:    ["#261f19", "#ce630b"],
    evening: ["#110d09", "#e88331"],
    sunset:  ["#090705", "#f4882f"],
    night:   ["#090705", "#291b10"],
  },
};

const THEMED_SKIES = new Set(Object.keys(THEME_SKY_OVERRIDES));

// ── Theme moon disc color ─────────────────────────────────────────────────────
const THEME_MOON = {
  cobalt:   "#a0c8ff",
  amber:    "#ffd580",
  crimson:  "#ff9090",
  violet:   "#d0a0ff",
  jade:     "#80ffb0",
  neon:     "#e896c9", // toned down from #ff70d0 — the owner found the original too bright
  arctic:   "#c0f0ff",
  solar:    "#ffb060",
  nebula:   "#e879f9",
  obsidian: "#a5b4fc",
  ember:    "#fdba74",
};

// ── Theme sun tint ────────────────────────────────────────────────────────────
const THEME_SUN = {
  cobalt:   ["#c0e0ff", "rgba(80,160,255,1.0)"],
  amber:    ["#ffdd00", "rgba(255,180,0,1.0)"],
  crimson:  ["#ff7070", "rgba(220,30,30,1.0)"],
  violet:   ["#e0b0ff", "rgba(160,80,255,1.0)"],
  jade:     ["#b0ffd0", "rgba(20,200,100,1.0)"],
  // Toned down from ["#ff80e0", "rgba(240,20,160,1.0)"] — the owner found the original
  // too bright. The fill is softened, and the glow's opacity is cut well below the
  // other full-intensity themes (Solar, Amber), since the glow bloom is most of what
  // reads as brightness, more than the fill color itself.
  neon:     ["#f0a8dd", "rgba(240,20,160,0.55)"],
  arctic:   ["#e8f8ff", "rgba(100,220,255,1.0)"],
  solar:    ["#fff060", "rgba(255,140,0,1.0)"],
  nebula:   ["#f0a0ff", "rgba(217,70,239,1.0)"],
  obsidian: ["#c7d2fe", "rgba(129,140,248,1.0)"],
  ember:    ["#fed7aa", "rgba(251,146,60,1.0)"],
};

// ── Theme star color ──────────────────────────────────────────────────────────
const THEME_STAR = {
  cobalt:   "#a0c8ff",
  amber:    "#ffd880",
  crimson:  "#ffaaaa",
  violet:   "#d0a0ff",
  jade:     "#80ffb0",
  neon:     "#ff80e0",
  arctic:   "#c0f0ff",
  solar:    "#ffcc80",
  nebula:   "#e879f9",
  obsidian: "#a5b4fc",
  ember:    "#fdba74",
};

// ── Sun config per phase ────────────────────────────────────────────────────────
// size and shadowRadius are expressed as fractions of the CURRENT screen width
// (computed at render time), not fixed pixel values — a fixed pixel sun sized for
// an iPhone renders as a tiny dot on an iPad's much wider screen. Fractions below
// are the original iPhone-tuned pixel values divided by a 390pt reference width,
// so the on-screen result is unchanged on a standard iPhone and scales correctly
// everywhere else.
// Disc colors stay warm on purpose — a sun's body doesn't turn violet, that
// would just look wrong. Only the glow (the atmospheric scatter around the
// disc) is nudged toward magenta on the three phases whose sky just changed,
// so the halo blends into its own sky instead of fighting it.
const SUN_CONFIG = {
  morning: { sizeFraction: 0.1744, topF: 0.84, leftF: 0.28, color: "#ffe0a0", shadow: "rgba(230,130,180,1.0)", shadowRadiusRatio: 0.882 },
  day:     { sizeFraction: 0.2564, topF: 0.08, leftF: 0.70, color: "#ffffff", shadow: "rgba(255,255,220,1.0)", shadowRadiusRatio: 0.800 },
  noon:    { sizeFraction: 0.2872, topF: 0.06, leftF: 0.52, color: "#ffffff", shadow: "rgba(255,255,240,1.0)", shadowRadiusRatio: 0.848 },
  evening: { sizeFraction: 0.2154, topF: 0.60, leftF: 0.72, color: "#ffe566", shadow: "rgba(220,100,180,1.0)", shadowRadiusRatio: 0.833 },
  sunset:  { sizeFraction: 0.2000, topF: 0.88, leftF: 0.80, color: "#ff8c55", shadow: "rgba(200,60,150,1.0)",  shadowRadiusRatio: 0.897 },
  night:   null,
};

// Moon disc size, also a fraction of screen width (84px / 390pt reference).
const MOON_SIZE_FRACTION = 0.2154;

// ── Star positions ───────────────────────────────────────────────────────────
// Fractional (0–1) rather than pre-multiplied by a screen size captured once at
// module load — on a much larger iPad screen, pre-multiplied positions would
// leave all 80 stars clustered in an iPhone-sized region in one corner instead
// of spread across the actual visible sky.
const STARS = Array.from({ length: 80 }, (_, index) => ({
  id:        index,
  xFraction: ((index * 37) % 100) / 100,
  yFraction: ((index * 53) % 90)  / 100 * 0.7,
  size:      1 + ((index * 7) % 3),
  delay:     (index * 0.37) % 4,
}));

// ── Twinkling star ────────────────────────────────────────────────────────────
const Star = React.memo(/** @param {{ x: number, y: number, size: number, delay: number, color: string }} props */ function Star({ x, y, size, delay, color }) {
  const twinkle = useRef(new Animated.Value(0.25)).current;
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    // Reduce Motion: hold stars at a fixed, visible brightness instead of
    // pulsing — 0.25 (the loop's dim end) would leave the whole sky looking
    // switched off rather than just still. useReducedMotion() resolves
    // asynchronously, so a loop may already be running by the time this
    // fires — stopAnimation() kills it before setValue takes over.
    if (reduceMotion) {
      twinkle.stopAnimation();
      twinkle.setValue(0.6);
      return;
    }
    let loop;
    const timeoutId = setTimeout(() => {
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(twinkle, { toValue: 1,    duration: 1250, useNativeDriver: true, isInteraction: false }),
          Animated.timing(twinkle, { toValue: 0.25, duration: 1250, useNativeDriver: true, isInteraction: false }),
        ])
      );
      loop.start();
    }, delay * 1000);
    return () => {
      clearTimeout(timeoutId);
      loop?.stop();
    };
  }, [reduceMotion]);

  return (
    <Animated.View
      style={{
        position:        "absolute",
        left:            x,
        top:             y,
        width:           size,
        height:          size,
        borderRadius:    size / 2,
        backgroundColor: color || "#ffffff",
        opacity:         twinkle,
      }}
    />
  );
});

// ── Main component ────────────────────────────────────────────────────────────
export default function SolarBackdrop({ children }) {
  const { activeTheme, accentColor } = useTheme() || {};

  // Reactive — re-renders on rotation, iPad Split View / Stage Manager resize,
  // and gives the real dimensions for whichever device this actually is, unlike
  // a one-time Dimensions.get() snapshot at module load.
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  // Re-derive sky colors every 60 seconds — each step is imperceptible
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick(prev => prev + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const hour        = new Date().getHours();
  const phase       = getSolarPhase(hour);
  const isNight     = phase === "night";
  const sunOpacity  = getSunOpacity();
  const moonOpacity = getMoonOpacity();

  const isAurora = !activeTheme || activeTheme === "default";
  const palette  = (activeTheme && THEMED_SKIES.has(activeTheme))
    ? THEME_SKY_OVERRIDES[activeTheme]
    : SKY_DEFAULT;

  const sky       = getInterpolatedSky(palette);
  const sunCfg    = getInterpolatedSunCfg();
  const sunTint   = activeTheme ? THEME_SUN[activeTheme] : null;
  const moonDisc  = (activeTheme && THEME_MOON[activeTheme]) ? THEME_MOON[activeTheme] : "#ffffff";
  const starColor = (activeTheme && THEME_STAR[activeTheme]) ? THEME_STAR[activeTheme] : "#ffffff";

  // Cap sizes so the orbs don't blow up on wide iPad screens
  const sunSize  = sunCfg ? Math.min(sunCfg.sizeFraction * windowWidth, 100) : 0;
  const moonSize = Math.min(MOON_SIZE_FRACTION * windowWidth, 90);

  const starElements = useMemo(
    () => isNight
      ? STARS.map(star => (
          <Star
            key={star.id}
            x={star.xFraction * windowWidth}
            y={star.yFraction * windowHeight}
            size={star.size}
            delay={star.delay}
            color={starColor}
          />
        ))
      : null,
    [isNight, starColor, windowWidth, windowHeight]
  );

  return (
    <View style={styles.root}>
      {/* Sky gradient — updates every 60 s with interpolated colors */}
      <LinearGradient
        colors={sky}
        style={{ position: "absolute", top: 0, left: 0, width: windowWidth, height: windowHeight }}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        pointerEvents="none"
      />

      {/* Sun — position and size also interpolate, so it arcs across the sky */}
      {sunCfg && sunOpacity > 0 && (
        <View style={{
          position:        "absolute",
          top:             Math.max(sunCfg.topFraction * windowHeight - sunSize / 2, MIN_DISC_TOP),
          left:            sunCfg.leftFraction * windowWidth  - sunSize / 2,
          width:           sunSize,
          height:          sunSize,
          borderRadius:    sunSize / 2,
          backgroundColor: sunTint ? sunTint[0] : sunCfg.color,
          shadowColor:     sunTint ? sunTint[1] : sunCfg.shadow,
          shadowOffset:    { width: 0, height: 0 },
          shadowOpacity:   sunOpacity,
          shadowRadius:    sunSize * sunCfg.shadowRadiusRatio,
          elevation:       24,
          opacity:         sunOpacity,
        }} />
      )}

      {/* Moon disc */}
      {moonOpacity > 0 && (
        <View style={{
          position:        "absolute",
          top:             -moonSize * 0.1,
          left:            windowWidth * 0.76 - moonSize / 2,
          width:           moonSize,
          height:          moonSize,
          borderRadius:    moonSize / 2,
          backgroundColor: moonDisc,
          shadowColor:     moonDisc,
          shadowOffset:    { width: 0, height: 0 },
          shadowOpacity:   1,
          shadowRadius:    moonSize * 0.6,
          elevation:       20,
          opacity:         moonOpacity,
        }} />
      )}

      {/* Stars */}
      {starElements}

      {/* The default theme's aurora, up whenever the moon is */}
      {isAurora && moonOpacity > 0 && <AuroraBands visibility={moonOpacity} />}

      <View
        style={{
          position: "absolute", top: 0, left: 0, width: windowWidth, height: windowHeight,
          backgroundColor: "rgba(4,6,12,0.28)",
        }}
      />
      {accentColor && (
        <View
          style={{
            position: "absolute", top: 0, left: 0, width: windowWidth, height: windowHeight,
            backgroundColor: accentColor + "0e",
          }}
          pointerEvents="none"
        />
      )}
      <View style={[styles.content, { zIndex: 1 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "#130a30" },
  content: { flex: 1 },
});
