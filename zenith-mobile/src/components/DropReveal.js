import React, { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Animated } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useAudioPlayer } from "expo-audio";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { CREDITS_ICON } from "../constants/currency";
import { RARITY_COLORS, RARITY_EMBLEMS, rarityKeyOf } from "../constants/loot";
import { useShareWordmark } from "../hooks/useShareWordmark";
import SparkBurst from "./SparkBurst";

// Real, distinct sounds per rarity (confirmed non-placeholder — each file has
// its own checksum).
const LOOT_SOUND_SOURCE = {
  junk:      require("../../assets/loot-sounds/junk.wav"),
  uncommon:  require("../../assets/loot-sounds/uncommon.wav"),
  rare:      require("../../assets/loot-sounds/rare.wav"),
  epic:      require("../../assets/loot-sounds/epic.wav"),
  legendary: require("../../assets/loot-sounds/legendary.wav"),
  mythic:    require("../../assets/loot-sounds/mythic.wav"),
};

// How long the sealed emblem builds tension before it flips, and how big the
// emblem is once it has. Both escalate with rarity: a Junk drop resolves
// almost instantly, a Mythic makes you wait for it.
// Mythic waits 1090 ms because its sound starts with the sealed box and is loudest
// 1.09 s in, so the loudest moment lands exactly on the flip.
const SUSPENSE_MS = { junk: 200, uncommon: 250, rare: 450, epic: 650, legendary: 850, mythic: 1090 };
// Two quiet taps while the sealed Mythic box builds, in ms from the start of the wait.
const MYTHIC_BUILD_TAPS_MS = [350, 750];
const EMBLEM_SIZE = { junk: 64,  uncommon: 72,  rare: 84,  epic: 96,  legendary: 104,  mythic: 112 };
const STAGE_PADDING = 32;       // room around the gift for the glow and sparks
const QUIET_STAGE_PADDING = 8;  // a drop with no glow or sparks needs almost none, which keeps the card short
const GIFT_SCALE = 0.95;        // the gift fills nearly all of its box; the icon glyph already has a margin
const SETTLE_MS = 250;    // pause after the flip before the reward screen moves on

// Epic/Legendary/Mythic each get a bigger celebration than the last, not the
// identical treatment — Mythic is supposed to be the single best outcome the
// loot system can produce, so it needs to read as more than "Epic in a
// different color". hapticPulsesAtMs are the extra Heavy impacts that follow the
// initial Success notification, in ms after the flip, placed on the loudest
// moments of that rarity's sound. Rare gets a glow only (sparkCount 0), and
// Junk/Uncommon none — a genuine step up at each tier without blurring them.
const CELEBRATION_BY_RARITY = {
  rare:      { sparkCount: 0,  sparkDistance: 0,   glowAlpha: "22", burstDuration: 0,   hapticPulsesAtMs: [] },
  epic:      { sparkCount: 6,  sparkDistance: 70,  glowAlpha: "30", burstDuration: 650, hapticPulsesAtMs: [] },
  legendary: { sparkCount: 10, sparkDistance: 90,  glowAlpha: "3c", burstDuration: 750, hapticPulsesAtMs: [450] },
  mythic:    { sparkCount: 14, sparkDistance: 110, glowAlpha: "48", burstDuration: 900, hapticPulsesAtMs: [340, 680] },
};

// Its own component because useAudioPlayer is a hook and each drop only ever
// needs one file. Mounted from the start so the sound is loaded by the time the
// emblem flips, and only played when `play` turns true. An unrecognized
// rarityKey falls back to Junk's sound — the plainest one — rather than
// playing nothing.
function DropSound({ rarityKey, play }) {
  const player = useAudioPlayer(LOOT_SOUND_SOURCE[rarityKey] ?? LOOT_SOUND_SOURCE.junk);
  useEffect(() => {
    if (!play) return;
    player.seekTo(0).catch(() => {});
    player.play();
  }, [play]);
  return null;
}

// A loot drop shown inside the reward screen: a sealed gift box that pulses for a
// beat, then flips to the real rarity. onDone fires once, shortly after the flip.
//
// The reward screen listens in on two moments so it can react around the drop:
// onSuspenseStart(rarityKey) when the sealed box begins to breathe, and
// onFlip(rarityKey) the instant it opens. skipSuspense cuts the wait: the drop
// still flips, with its haptic and sound, it just does not make anyone wait first.
export default function DropReveal({ drop, onDone, onSuspenseStart = null, onFlip = null, skipSuspense = false }) {
  const reduceMotion = useReducedMotion();
  const rarityKey    = rarityKeyOf(drop);
  const color        = RARITY_COLORS[rarityKey] ?? RARITY_COLORS.common;
  const emblemName   = RARITY_EMBLEMS[rarityKey] ?? RARITY_EMBLEMS.junk;
  const size         = EMBLEM_SIZE[rarityKey] ?? EMBLEM_SIZE.junk;
  const celebration  = CELEBRATION_BY_RARITY[rarityKey] ?? null;
  const stageSize    = size + (celebration ? STAGE_PADDING : QUIET_STAGE_PADDING);
  const isShareable  = celebration !== null && celebration.sparkCount > 0;
  const rarityName   = rarityKey.toUpperCase();

  const [revealed, setRevealed] = useState(false);
  // Mythic's sound is loudest 1.09 s in, so it starts with the wait and peaks at the flip.
  const soundStartsWithSuspense = rarityKey === "mythic" && !skipSuspense && !reduceMotion;
  const pulse   = useRef(new Animated.Value(0)).current;
  const pop     = useRef(new Animated.Value(reduceMotion ? 1 : 0.5)).current;
  const shareRef = useRef(null);
  const { wordmarkVisible, shareWithWordmark } = useShareWordmark();

  // Suspense: the sealed emblem breathes until it's time to flip. Reduce Motion
  // skips the wait entirely, since the wait is the animation.
  const flipEarly = useRef(null);

  useEffect(() => {
    if (reduceMotion) { setRevealed(true); return; }

    Haptics.selectionAsync();
    onSuspenseStart?.(rarityKey);
    const buildTapTimers = rarityKey === "mythic" && !skipSuspense
      ? MYTHIC_BUILD_TAPS_MS.map(tapAt => setTimeout(() => Haptics.selectionAsync(), tapAt))
      : [];
    const breathing = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]));
    breathing.start();
    const flip = () => { breathing.stop(); setRevealed(true); };
    const flipTimer = setTimeout(flip, skipSuspense ? 0 : (SUSPENSE_MS[rarityKey] ?? 500));
    flipEarly.current = () => { clearTimeout(flipTimer); flip(); };

    return () => { clearTimeout(flipTimer); buildTapTimers.forEach(clearTimeout); breathing.stop(); };
  }, []);

  // Skip pressed while the box is still breathing: open it now.
  useEffect(() => {
    if (skipSuspense) flipEarly.current?.();
  }, [skipSuspense]);

  // The flip: haptics, the emblem springing in, then a short settle before
  // handing control back to the reward screen.
  useEffect(() => {
    if (!revealed) return;

    onFlip?.(rarityKey);
    const pulseTimers = [];
    if (celebration) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      for (const pulseAt of celebration.hapticPulsesAtMs) {
        pulseTimers.push(setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), pulseAt));
      }
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }

    if (!reduceMotion) {
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, tension: 90, friction: 7 }).start();
    }
    const settleTimer = setTimeout(onDone, reduceMotion ? 0 : SETTLE_MS);

    return () => { clearTimeout(settleTimer); pulseTimers.forEach(clearTimeout); };
  }, [revealed]);

  const sealedScale   = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] });
  const sealedOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const emblemBox     = { width: size, height: size };
  const badgeSize     = Math.round(size * 0.38);
  const badgeBox      = { width: badgeSize, height: badgeSize, borderRadius: badgeSize / 2 };

  return (
    <View style={styles.wrap}>
      <DropSound rarityKey={rarityKey} play={revealed || soundStartsWithSuspense} />

      {/* Everything captured when sharing — the Share button lives outside this. */}
      <View
        ref={shareRef}
        collapsable={false}
        style={styles.shareable}
        accessible={revealed}
        accessibilityLabel={`${rarityName} drop, ${drop.credits_earned} Credits`}
      >
        <View style={{ width: stageSize, height: stageSize, alignItems: "center", justifyContent: "center" }}>
          {/* A ring around the emblem, not a filled disc behind it, so the emblem
              itself always sits on the plain card and keeps its contrast. */}
          {revealed && celebration && (
            <View style={[styles.glow, {
              width:       stageSize,
              height:      stageSize,
              borderRadius: stageSize / 2,
              borderColor: color + celebration.glowAlpha,
              shadowColor: color,
            }]} />
          )}
          {revealed && celebration && celebration.sparkCount > 0 && !reduceMotion && (
            <SparkBurst color={color} celebration={celebration} glyph={CREDITS_ICON} />
          )}

          {revealed ? (
            // The drop is a gift box in the rarity's color. The rarity's own shape
            // (star, diamond, bolt...) rides on its corner, so the rarity still
            // doesn't live in hue alone.
            <Animated.View style={[styles.gift, emblemBox, { transform: [{ scale: pop }] }]}>
              <Ionicons name="gift" size={size * GIFT_SCALE} color={color} />
              <View style={[styles.badge, badgeBox, { borderColor: color }]}>
                <Ionicons name={emblemName} size={badgeSize * 0.55} color={color} />
              </View>
            </Animated.View>
          ) : (
            // Sealed: the same box, unopened and colorless, breathing until it flips.
            <Animated.View style={[styles.gift, emblemBox, { opacity: sealedOpacity, transform: [{ scale: sealedScale }] }]}>
              <Ionicons name="gift-outline" size={size * GIFT_SCALE} color="rgba(255,255,255,0.45)" />
            </Animated.View>
          )}
        </View>

        {/* Kept in the layout (just invisible) until the flip, so the screen doesn't jump. */}
        <Text style={[styles.rarityName, { color, opacity: revealed ? 1 : 0 }]}>{rarityName}</Text>
        <Text style={[styles.credits, { opacity: revealed ? 1 : 0 }]}>{CREDITS_ICON} +{drop.credits_earned}</Text>
        {isShareable && <Text style={[styles.wordmark, { opacity: wordmarkVisible ? 1 : 0 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">TAMIRO</Text>}
      </View>

      {isShareable && (
        <TouchableOpacity
          style={[styles.shareBtn, { borderColor: color, opacity: revealed ? 1 : 0 }]}
          onPress={() => shareWithWordmark(shareRef, "Share your drop")}
          disabled={!revealed}
          accessibilityRole="button"
          accessibilityLabel="Share this drop"
        >
          <Text style={[styles.shareText, { color }]}>Share</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:      { alignSelf: "stretch", alignItems: "center", gap: 8 },
  // Shared as an image on its own, outside the app, so it needs its own real
  // background — it normally just shows the dark card behind it (the reward
  // screen's drop stage, COLORS.surface), which a capture of this view alone would otherwise miss.
  shareable: { alignSelf: "stretch", alignItems: "center", gap: 4, backgroundColor: COLORS.surface },
  glow: {
    position:      "absolute",
    borderWidth:   3,
    shadowOffset:  { width: 0, height: 0 },
    shadowRadius:  14,
    shadowOpacity: 0.7,
  },
  gift: {
    alignItems:     "center",
    justifyContent: "center",
  },
  // The rarity's shape on the gift's lower corner. A solid dark disc, so it reads on
  // any gift color.
  badge: {
    position:        "absolute",
    right:           -4,
    bottom:          -2,
    borderWidth:     1.5,
    backgroundColor: "rgba(9,12,19,0.95)",
    alignItems:      "center",
    justifyContent:  "center",
  },
  rarityName: { fontFamily: FONTS.monoBold, fontSize: 18, letterSpacing: 4 },
  credits:    { color: COLORS.gold, fontFamily: FONTS.monoBold, fontSize: 24 },
  wordmark: {
    color:         "rgba(255,255,255,0.25)",
    fontSize:      10,
    fontFamily:    FONTS.bold,
    letterSpacing: 4,
    marginTop:     2,
  },
  shareBtn: {
    borderWidth:       1,
    borderRadius:      8,
    paddingHorizontal: 22,
    paddingVertical:   8,
  },
  shareText: { fontSize: 12, fontFamily: FONTS.bold, letterSpacing: 1 },
});
