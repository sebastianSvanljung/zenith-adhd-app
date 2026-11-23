import { Animated, Easing } from "react-native";

// How the rank-up card's own animations are built. They are kept out of the card so
// the card reads as layout and the timing reads as timing.

export const CHARGE_STARTS_AT_MS = 160;

export const ARRIVAL_EASING = {
  linear:    Easing.linear,
  outCubic:  Easing.out(Easing.cubic),
  inCubic:   Easing.in(Easing.cubic),
  outExpo:   Easing.out(Easing.exp),
  inOutQuad: Easing.inOut(Easing.quad),
};

const DISC_DIP = { step: 0.98, newRank: 0.96, tamiro: 0.94 };
const POP_MS          = 90;
const HIT_SETTLE_MS   = 220;
const SINK_DOWN_MS    = 120;
const SINK_BACK_MS    = 240;
const STALL_AT        = 0.86;
const SHAKE_PT        = 2;
const SHAKE_STEP_MS   = 30;

export function timeTo(value, toValue, { delay = 0, duration, easing = Easing.out(Easing.cubic), native = true }) {
  return Animated.timing(value, { toValue, delay, duration, easing, useNativeDriver: native });
}

/**
 * The ring filling round the disc. It uses the JS driver, because an SVG stroke
 * offset cannot run natively. A rank that pushes through stalls near the end, holds,
 * then finishes in a rush; both versions take exactly `chargeMs`.
 */
export function chargeAnimation(charge, plan) {
  const stall = plan.arrival?.stall;
  if (!stall) {
    return timeTo(charge, 1, { delay: CHARGE_STARTS_AT_MS, duration: plan.chargeMs, easing: Easing.in(Easing.quad), native: false });
  }

  const climbMs = plan.chargeMs - stall.holdMs - stall.pushMs;
  return Animated.sequence([
    Animated.delay(CHARGE_STARTS_AT_MS),
    timeTo(charge, STALL_AT, { duration: climbMs, easing: Easing.in(Easing.quad), native: false }),
    Animated.delay(stall.holdMs),
    timeTo(charge, 1, { duration: stall.pushMs, easing: Easing.out(Easing.quad), native: false }),
  ]);
}

/** The disc dipping while the ring fills, then popping at the snap. A "hit" lands once and settles; otherwise it springs. */
export function discAnimation(disc, plan) {
  const settle = plan.arrival?.hit
    ? timeTo(disc, 1, { duration: HIT_SETTLE_MS })
    : Animated.spring(disc, { toValue: 1, tension: 90, friction: 7, useNativeDriver: true });

  return Animated.sequence([
    Animated.delay(CHARGE_STARTS_AT_MS),
    timeTo(disc, plan.dip ?? DISC_DIP[plan.kind], { duration: plan.chargeMs, easing: Easing.in(Easing.quad) }),
    timeTo(disc, plan.pop, { duration: POP_MS }),
    settle,
  ]);
}

/**
 * Everything that runs for a rank's arrival: the progress values its layers read,
 * the sink for a rank that lands with weight, and the shake while a rank holds.
 * `values` is { progress, steady, sink, shake }.
 */
export function arrivalAnimations(plan, values) {
  const { arrival, snapAtMs } = plan;
  if (!arrival) return [];

  const animations = [
    timeTo(values.progress, 1, { delay: snapAtMs + arrival.atMs, duration: arrival.durationMs, easing: ARRIVAL_EASING[arrival.easing] }),
    timeTo(values.steady,   1, { delay: snapAtMs + arrival.atMs, duration: arrival.durationMs, easing: Easing.linear }),
  ];

  if (arrival.sinkPt) {
    animations.push(Animated.sequence([
      Animated.delay(snapAtMs),
      timeTo(values.sink, arrival.sinkPt, { duration: SINK_DOWN_MS, easing: Easing.out(Easing.quad) }),
      timeTo(values.sink, 0, { duration: SINK_BACK_MS, easing: Easing.inOut(Easing.quad) }),
    ]));
  }

  if (arrival.stall) {
    const holdStartsAt = CHARGE_STARTS_AT_MS + plan.chargeMs - arrival.stall.holdMs - arrival.stall.pushMs;
    animations.push(Animated.sequence([
      Animated.delay(holdStartsAt),
      ...[SHAKE_PT, -SHAKE_PT, SHAKE_PT, -SHAKE_PT, 0].map(offset => timeTo(values.shake, offset, { duration: SHAKE_STEP_MS, easing: Easing.linear })),
    ]));
  }

  return animations;
}
