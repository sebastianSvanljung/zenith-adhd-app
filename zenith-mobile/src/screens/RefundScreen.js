import React from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, SafeAreaView, Linking } from "react-native";
import ScreenHeader from "../components/ScreenHeader";
import { COLORS } from "../constants/colors";

export default function RefundScreen({ navigation }) {
  return (
    <SafeAreaView style={styles.root}>
      <ScreenHeader title="Refund Policy" onBack={() => navigation.goBack()} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Text style={styles.effective}>Effective August 2026</Text>

        <Section title="How purchases work">
          <Text style={styles.body}>PRO and ELITE subscriptions are currently sold exclusively through the Apple App Store as in-app purchases. Tamiro does not process or store your payment details, and doesn't bill you directly.</Text>
        </Section>

        <Section title="Paid but seeing Free?">
          <Text style={styles.body}>Check your iPhone's Settings → [your name] → Subscriptions. If Apple shows you as subscribed but the app still shows Free, tap Restore purchases under More → Your plan. If that doesn't help, contact us and we'll re-link it, no refund needed.</Text>
        </Section>

        <Section title="Requesting a refund">
          <Text style={styles.body}>If you want your money back, that's handled by Apple, not Tamiro — we have no ability to issue one ourselves.</Text>
          <Bullet text="Request one at reportaproblem.apple.com" />
          <Bullet text="Or from your iPhone: Settings → [your name] → Subscriptions" />
        </Section>

        <Section title="What Tamiro can help with">
          <Text style={styles.body}>Credits cannot be bought with money. They are only earned in the app, for example by completing sessions, opening loot, keeping a streak, reaching skill and focus time milestones, claiming the daily challenge, and prestiging a skill. So there is nothing to refund there. If you're double-charged or hit a billing bug on our end, contact us and we'll investigate and help you get it sorted.</Text>
        </Section>

        <Section title="Changes to this policy">
          <Text style={styles.body}>As Tamiro adds new in-app purchase options (Android, once in development), this policy will be updated to match.</Text>
        </Section>

        <TouchableOpacity onPress={() => Linking.openURL("mailto:contact@tamiroapp.org")}>
          <Text style={styles.contact}>Questions? contact@tamiroapp.org</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }) {
  return (
    <View style={{ marginBottom: 20 }}>
      <Text style={sStyles.title}>{title}</Text>
      {children}
    </View>
  );
}
function Bullet({ text }) {
  return <Text style={[sStyles.body, { paddingLeft: 8 }]}>· {text}</Text>;
}

const sStyles = StyleSheet.create({
  title: { color: COLORS.text, fontSize: 14, fontWeight: "700", marginBottom: 8 },
  body:  { color: COLORS.textMuted, fontSize: 13, lineHeight: 20, marginBottom: 6 },
});

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: "transparent" },
  scroll:     { flex: 1 },
  content:    { padding: 16, paddingBottom: 40 },
  effective:  { color: COLORS.textMuted, fontSize: 12, marginBottom: 20 },
  body:       { color: COLORS.textMuted, fontSize: 13, lineHeight: 20, marginBottom: 6 },
  contact:    { color: COLORS.accent, fontSize: 13, textAlign: "center", marginTop: 8 },
});
