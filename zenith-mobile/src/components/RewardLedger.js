import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";
import { CEREMONY_TIMING } from "../constants/rewardCeremony";
import { useReducedMotion } from "../hooks/useReducedMotion";
import Arrival from "./Arrival";
import SkillProgress from "./SkillProgress";

const PANEL_FADE_MS = 200;
const SKILL_ROW_HEIGHT = 30;   // reserved up front, so the rows below never shift when the bar mounts

// Everything the session earned, in one panel instead of one card per line.
//
// The whole panel is laid out the moment it mounts, with every row already at its
// final height and invisible, so nothing above or below it moves while it prints.
// The order is the order of `rows`: the skill bar fills first, then each other
// row rises in, 80 ms apart (the first four stagger, any beyond arrive with the
// fourth so a long list never drags).
//
// onDone fires once, when the last row is in. `skipped` shows everything at once.
// `children` sit at the bottom of the panel, below a hairline, for the reflection row.
export default function RewardLedger({ rows, skillName, skillColor, skillProgress, skipped, onDone, children }) {
  const reduceMotion = useReducedMotion();
  const showAtOnce = reduceMotion || skipped;

  const hasSkillRow = rows[0]?.kind === "skill";
  const otherRows = rows.filter(row => row.kind !== "skill");

  const [skillBarMounted, setSkillBarMounted] = useState(false);
  const [otherRowsPlaying, setOtherRowsPlaying] = useState(false);
  const hasFinished = useRef(false);

  const finish = () => {
    if (hasFinished.current) return;
    hasFinished.current = true;
    onDone();
  };

  // The panel fades in first; the skill bar starts filling once it has.
  useEffect(() => {
    const timer = setTimeout(() => setSkillBarMounted(true), showAtOnce ? 0 : PANEL_FADE_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!skipped) return;
    setSkillBarMounted(true);
    setOtherRowsPlaying(true);
  }, [skipped]);

  // With no skill bar to wait for, the other rows start as soon as the panel is in.
  useEffect(() => {
    if (skillBarMounted && !hasSkillRow) setOtherRowsPlaying(true);
  }, [skillBarMounted]);

  const lastRowDelay = (Math.min(otherRows.length, CEREMONY_TIMING.staggeredRows) - 1) * CEREMONY_TIMING.ledgerStaggerMs;

  useEffect(() => {
    if (!otherRowsPlaying) return;
    const timer = setTimeout(finish, showAtOnce || otherRows.length === 0 ? 0 : lastRowDelay + CEREMONY_TIMING.ledgerRowMs);
    return () => clearTimeout(timer);
  }, [otherRowsPlaying, showAtOnce]);

  return (
    <Arrival rise={0} duration={PANEL_FADE_MS} instant={showAtOnce} style={styles.panel}>
      {hasSkillRow && (
        <View style={styles.skillRow}>
          {skillBarMounted && skillProgress && (
            <SkillProgress
              skillName={skillName}
              color={skillColor}
              progress={skillProgress}
              skipped={skipped}
              onDone={() => setOtherRowsPlaying(true)}
            />
          )}
        </View>
      )}

      {otherRows.map((row, index) => (
        <Arrival
          key={row.key}
          play={otherRowsPlaying}
          instant={showAtOnce}
          delay={Math.min(index, CEREMONY_TIMING.staggeredRows - 1) * CEREMONY_TIMING.ledgerStaggerMs}
          rise={6}
          duration={CEREMONY_TIMING.ledgerRowMs}
          style={[styles.row, (hasSkillRow || index > 0) && styles.rowDivider]}
        >
          <View style={styles.rowText}>
            <Text style={styles.label}>{row.label}</Text>
            {row.detail ? <Text style={styles.detail}>{row.detail}</Text> : null}
          </View>
          {row.value ? <Text style={styles.value}>{row.value}</Text> : null}
        </Arrival>
      ))}

      {children ? <View style={[styles.footerSlot, (hasSkillRow || otherRows.length > 0) && styles.rowDivider]}>{children}</View> : null}
    </Arrival>
  );
}

const styles = StyleSheet.create({
  panel: {
    alignSelf:       "stretch",
    backgroundColor: SURFACE.ceremony,
    borderWidth:     1,
    borderColor:     SURFACE.cardBorder,
    borderRadius:    RADIUS.large,
    paddingHorizontal: 16,
    paddingVertical:   6,
  },
  skillRow: { minHeight: SKILL_ROW_HEIGHT, justifyContent: "center", paddingVertical: 10 },
  row: {
    flexDirection:  "row",
    alignItems:     "center",
    justifyContent: "space-between",
    gap:            12,
    paddingVertical: 12,
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: SURFACE.divider },
  rowText:    { flex: 1, gap: 2 },
  label: {
    fontFamily:    FONTS.monoBold,
    fontSize:      11,
    letterSpacing: 1.6,
    color:         "rgba(255,255,255,0.8)",
  },
  detail: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.text },
  value:  { fontFamily: FONTS.monoBold, fontSize: 14, color: COLORS.gold },
  footerSlot: { paddingVertical: 12 },
});
