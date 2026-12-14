import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import SectionCard from "./SectionCard";
import SkillIcon from "./SkillIcon";
import ReflectionRow, { REFLECTION_LEVELS } from "./ReflectionRow";
import { COLORS, SKILL_COLORS } from "../constants/colors";
import { FONTS } from "../constants/fonts";
import { formatDuration } from "../utils/formatDuration";

function FeelingTag({ rating, skillColor }) {
  const feeling = REFLECTION_LEVELS.find(level => level.rating === rating);
  return feeling ? (
    <View style={[styles.tag, { backgroundColor: skillColor + "33" }]}>
      <Text style={styles.tagText}>{feeling.label}</Text>
    </View>
  ) : (
    <View style={[styles.tag, styles.tagEmpty]}>
      <Text style={[styles.tagText, styles.tagTextEmpty]}>Rate</Text>
    </View>
  );
}

// One session on the day's line: skill icon, what it was, how long, and how it felt.
function Entry({ session, isLast, isExpanded, onToggle, onSaved, accentColor }) {
  const skillKey = (session.skill_name ?? "").toUpperCase();
  const skillColor = SKILL_COLORS[skillKey] || accentColor;
  const canRate = session.id != null;

  return (
    <View style={styles.entry}>
      <View style={styles.rail}>
        <View style={[styles.iconTile, { backgroundColor: skillColor + "2e" }]}>
          <SkillIcon skill={skillKey} size={20} color={skillColor} />
        </View>
        {!isLast && <View style={styles.railLine} />}
      </View>

      <View style={[styles.content, !isLast && styles.contentSpaced]}>
        <TouchableOpacity
          style={styles.summary}
          onPress={onToggle}
          disabled={!canRate}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${session.title}, how it went`}
          accessibilityState={{ expanded: isExpanded }}
        >
          <View style={styles.words}>
            <Text style={styles.title} numberOfLines={2}>{session.title}</Text>
            <Text style={styles.skill}>{session.skill_name || "Session"}</Text>
            {!isExpanded && session.reflection_note ? (
              <Text style={styles.note}>“{session.reflection_note}”</Text>
            ) : null}
          </View>
          <View style={styles.figures}>
            <Text style={styles.duration}>{formatDuration(session.minutes)}</Text>
            {canRate && <FeelingTag rating={session.reflection_rating} skillColor={skillColor} />}
          </View>
        </TouchableOpacity>

        {isExpanded && (
          <ReflectionRow
            taskId={session.id}
            skillColor={skillColor}
            initialRating={session.reflection_rating ?? null}
            initialNote={session.reflection_note ?? ""}
            onSaved={onSaved}
          />
        )}
      </View>
    </View>
  );
}

/**
 * @param {{
 *   group: { key: string, label: string, totalMinutes: number, sessions: any[] },
 *   expandedId: number | null,
 *   onToggle: (sessionId: number) => void,
 *   onSaved: (sessionId: number, changes: { rating?: number, note?: string | null }) => void,
 *   accentColor: string,
 * }} props
 */
export default function HistoryDay({ group, expandedId, onToggle, onSaved, accentColor }) {
  return (
    <SectionCard title={group.label} detail={formatDuration(group.totalMinutes)}>
      <View>
        {group.sessions.map((session, index) => (
          <Entry
            key={session.id ?? `${group.key}-${index}`}
            session={session}
            isLast={index === group.sessions.length - 1}
            isExpanded={session.id != null && expandedId === session.id}
            onToggle={() => onToggle(session.id)}
            onSaved={changes => onSaved(session.id, changes)}
            accentColor={accentColor}
          />
        ))}
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  entry:    { flexDirection: "row", gap: 12 },
  rail:     { alignItems: "center", gap: 4 },
  iconTile: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  railLine: { flex: 1, width: 2, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.12)" },

  content:       { flex: 1, gap: 10 },
  contentSpaced: { paddingBottom: 14 },
  summary:       { flexDirection: "row", gap: 12, minHeight: 44 },
  words:         { flex: 1, gap: 2 },
  title:         { color: COLORS.white, fontSize: 14, fontFamily: FONTS.semiBold },
  skill:         { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular },
  note:          { color: COLORS.white, fontSize: 12, fontFamily: FONTS.regular, fontStyle: "italic", lineHeight: 17, marginTop: 4 },
  figures:       { alignItems: "flex-end", gap: 6 },
  duration:      { color: COLORS.white, fontSize: 14, fontFamily: FONTS.bold },

  tag:          { borderRadius: 20, paddingHorizontal: 9, paddingVertical: 3 },
  tagEmpty:     { borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.45)", paddingVertical: 2 },
  tagText:      { color: COLORS.white, fontSize: 11, fontFamily: FONTS.semiBold },
  tagTextEmpty: { color: COLORS.textMuted },
});
