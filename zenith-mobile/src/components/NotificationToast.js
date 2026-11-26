import React, { useEffect, useRef } from "react";
import { View, Text, Pressable, Animated, Easing, AccessibilityInfo, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useReducedMotionResolved } from "../hooks/useReducedMotion";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";

const APPEAR_MS = 150;
const LEAVE_MS  = 200;

// Each kind has its own shape as well as its own colour, so colour is never the only sign.
// "info" is not drawn in the theme accent: on this see-through surface some accents are too
// faint over a bright sky.
const KINDS = {
  success:     { icon: "checkmark-circle-outline",   color: COLORS.green,      spoken: "" },
  info:        { icon: "information-circle-outline", color: COLORS.textSoft,   spoken: "" },
  error:       { icon: "alert-circle-outline",       color: COLORS.dangerText, spoken: "Error. " },
  streak_lost: { icon: "flame-outline",              color: COLORS.streak,     spoken: "" },
};

/**
 * @param {{ toast: { id: number | string, type: string, message: string, detail?: string, value?: string, duration?: number }, announce: boolean, onDismiss?: (id: any) => void }} props
 */
function Toast({ toast, announce, onDismiss }) {
  const kind = KINDS[/** @type {keyof typeof KINDS} */ (toast.type)] ?? KINDS.info;
  const reduceMotion = useReducedMotionResolved();
  const opacity = useRef(new Animated.Value(0)).current;
  const spoken = [toast.message, toast.detail, toast.value].filter(Boolean).join(". ");

  useEffect(() => {
    if (announce) AccessibilityInfo.announceForAccessibility(`${kind.spoken}${spoken}`);
  }, []);

  useEffect(() => {
    if (reduceMotion === null) return undefined;
    if (reduceMotion) {
      opacity.setValue(1);
      return undefined;
    }
    const appear = Animated.timing(opacity, { toValue: 1, duration: APPEAR_MS, easing: Easing.out(Easing.quad), useNativeDriver: true });
    appear.start();
    // The list removes the notification when its time is up; the fade ends just then.
    const leave = toast.duration
      ? setTimeout(() => Animated.timing(opacity, { toValue: 0, duration: LEAVE_MS, useNativeDriver: true }).start(), toast.duration - LEAVE_MS)
      : undefined;
    return () => {
      appear.stop();
      clearTimeout(leave);
    };
  }, [reduceMotion]);

  return (
    <Animated.View style={{ opacity }}>
      <Pressable
        style={({ pressed }) => [styles.toast, pressed && styles.pressed]}
        onPress={() => onDismiss?.(toast.id)}
        accessibilityRole="button"
        accessibilityLabel={`Dismiss notification: ${kind.spoken}${spoken}`}
        accessibilityHint="Double tap to dismiss"
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name={/** @type {import("../types").IoniconName} */ (kind.icon)} size={24} color={kind.color} />
        </View>
        <View style={styles.words}>
          <Text style={styles.message} numberOfLines={2} maxFontSizeMultiplier={1.2}>{toast.message}</Text>
          {Boolean(toast.detail) && <Text style={styles.detail} numberOfLines={2} maxFontSizeMultiplier={1.2}>{toast.detail}</Text>}
        </View>
        {Boolean(toast.value) && <Text style={styles.value} maxFontSizeMultiplier={1.2}>{toast.value}</Text>}
      </Pressable>
    </Animated.View>
  );
}

/**
 * The notifications at the bottom of the screen. Only a notification itself takes a touch.
 * `announce` is false on the copy drawn inside a running session, so that each notification
 * is read out once and not twice.
 *
 * @param {{ notifications?: Array<any>, announce?: boolean, onDismiss?: (id: any) => void }} props
 */
export default function NotificationToast({ notifications, announce = true, onDismiss }) {
  if (!notifications?.length) return null;
  return (
    <View style={styles.root} pointerEvents="box-none">
      {notifications.map(toast => <Toast key={toast.id} toast={toast} announce={announce} onDismiss={onDismiss} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position:  "absolute",
    bottom:    90,
    left:      16,
    right:     16,
    maxWidth:  420,
    alignSelf: "center",
    gap:       8,
    zIndex:    999,
  },
  toast: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               12,
    minHeight:         52,
    paddingVertical:   12,
    paddingHorizontal: 14,
    borderRadius:      RADIUS.medium,
    borderWidth:       1,
    borderColor:       "rgba(255,255,255,0.10)",
    backgroundColor:   SURFACE.ceremony,
  },
  pressed: { opacity: 0.85 },
  words:   { flex: 1 },
  message: { color: COLORS.white, fontSize: 14, lineHeight: 20, fontFamily: FONTS.semiBold },
  detail:  { color: COLORS.textSoft, fontSize: 13, lineHeight: 18, fontFamily: FONTS.regular },
  value:   { color: COLORS.gold, fontSize: 14, fontFamily: FONTS.monoBold },
});
