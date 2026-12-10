import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { RADIUS, SURFACE } from "../constants/layout";
import { CEREMONY_TIMING } from "../constants/rewardCeremony";
import { useReducedMotion } from "../hooks/useReducedMotion";
import Arrival from "./Arrival";
import UnlockedMedals from "./UnlockedMedals";

const PANEL_FADE_MS = 200;

// Everything the session earned, in one panel instead of one card per line.
//
// The whole panel is laid out the moment it mounts, with every row already at its
// final height and invisible, so nothing above or below it moves while it prints.
// Each row rises in, in the order of `rows`, 80 ms apart (the first four stagger, any beyond arrive with the
// fourth so a long list never drags).
//
// onDone fires once, when the last row is in. `skipped` shows everything at once.
export default function RewardLedger({ rows, skipped, onDone }) {
  const reduceMotion = useReducedMotion();
  const showAtOnce = reduceMotion || skipped;

  const [isPlaying, setPlaying] = useState(false);
  const hasFinished = useRef(false);

  const finish = () => {
    if (hasFinished.current) return;
    hasFinished.current = true;
    onDone();
  };

  // The panel fades in first; the rows start once it has.
  useEffect(() => {
    const timer = setTimeout(() => setPlaying(true), showAtOnce ? 0 : PANEL_FADE_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (skipped) setPlaying(true);
  }, [skipped]);

  const lastRowDelay = (Math.min(rows.length, CEREMONY_TIMING.staggeredRows) - 1) * CEREMONY_TIMING.ledgerStaggerMs;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(finish, showAtOnce ? 0 : lastRowDelay + CEREMONY_TIMING.ledgerRowMs);
    return () => clearTimeout(timer);
  }, [isPlaying, showAtOnce]);

  return (
    <Arrival rise={0} duration={PANEL_FADE_MS} instant={showAtOnce} style={styles.panel}>
      {rows.map((row, index) => (
        <Arrival
          key={row.key}
          play={isPlaying}
          instant={showAtOnce}
          delay={Math.min(index, CEREMONY_TIMING.staggeredRows - 1) * CEREMONY_TIMING.ledgerStaggerMs}
          rise={6}
          duration={CEREMONY_TIMING.ledgerRowMs}
          style={[styles.row, index > 0 && styles.rowDivider]}
        >
          {row.kind === "achievements" ? <UnlockedMedals awards={row.awards} /> : (
            <>
              <Text style={styles.label}>{row.label}</Text>
              <Text style={styles.value}>{row.value}</Text>
            </>
          )}
        </Arrival>
      ))}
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
  row: {
    flexDirection:  "row",
    alignItems:     "center",
    justifyContent: "space-between",
    gap:            12,
    paddingVertical: 12,
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: SURFACE.divider },
  label: {
    flex:          1,
    fontFamily:    FONTS.monoBold,
    fontSize:      11,
    letterSpacing: 1.6,
    color:         "rgba(255,255,255,0.8)",
  },
  value:  { fontFamily: FONTS.monoBold, fontSize: 14, color: COLORS.gold },
});
