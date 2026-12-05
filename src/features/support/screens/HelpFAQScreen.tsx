import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";

type Props = NativeStackScreenProps<RootStackParamList, "HelpFAQ">;

const FAQS = [
  {
    question: "How do I update my profile?",
    answer:
      "Open Account, choose Profile, then select the section you want to edit. Changes are saved to your Pathway account.",
  },
  {
    question: "How do I change my password?",
    answer:
      "Open Account > Settings and choose Change beside Password. We will send a password-reset code to your account email.",
  },
  {
    question: "Why are some resources or practice tasks unavailable?",
    answer:
      "The learning content shown depends on the selected career pathway and the content currently available for it. If a link is broken or content looks wrong, send us feedback with a short description.",
  },
  {
    question: "How do I save an opportunity?",
    answer:
      "Open an opportunity and use its save control. You can find saved opportunities from the Opportunities area while signed in.",
  },
  {
    question: "Can I export or delete my account in the app?",
    answer:
      "Data export and in-app account deletion are not currently available. You can contact privacy@pathwayapp.com to ask about your personal information or request account deletion.",
  },
  {
    question: "How do I control product analytics?",
    answer:
      "Open Account > Settings > Privacy. Product analytics are optional and can be turned off there. Essential security and error diagnostics may still be processed.",
  },
];

export function HelpFAQScreen({ navigation }: Props) {
  const [expandedQuestion, setExpandedQuestion] = useState<string | null>(null);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]} testID="help-faq-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backLabel}>‹  Back</Text>
        </Pressable>
        <Text style={styles.title}>Help and FAQs</Text>
        <Text style={styles.subtitle}>Quick answers to common questions.</Text>

        <View style={styles.card}>
          {FAQS.map((item, index) => {
            const expanded = expandedQuestion === item.question;
            return (
              <View
                key={item.question}
                style={[styles.faqItem, index === FAQS.length - 1 && styles.lastFaqItem]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => setExpandedQuestion(expanded ? null : item.question)}
                  style={styles.questionRow}
                >
                  <Text style={styles.question}>{item.question}</Text>
                  <Text style={styles.chevron}>{expanded ? "−" : "›"}</Text>
                </Pressable>
                {expanded ? <Text style={styles.answer}>{item.answer}</Text> : null}
              </View>
            );
          })}
        </View>

        <View style={styles.contactCard}>
          <Text style={styles.contactTitle}>Still need help?</Text>
          <Text style={styles.answer}>
            Send feedback and tell us what happened. When you are signed in, we can notify you
            when the team replies.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate("Feedback")}
            style={styles.feedbackButton}
          >
            <Text style={styles.feedbackButtonText}>Send feedback</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  content: { flexGrow: 1, padding: spacing.lg, paddingBottom: spacing.xxxl },
  backButton: {
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  backLabel: { ...typography.caption, color: colors.textSecondary },
  title: { ...typography.sectionTitle, color: colors.text, marginTop: spacing.lg },
  subtitle: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  faqItem: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingVertical: spacing.md,
  },
  lastFaqItem: { borderBottomWidth: 0 },
  questionRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  question: { ...typography.bodyMedium, color: colors.text, flex: 1 },
  chevron: { ...typography.bodyMedium, color: colors.textSecondary, fontSize: 22 },
  answer: { ...typography.body, color: colors.textSecondary, marginTop: spacing.sm },
  contactCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  contactTitle: { ...typography.bodyMedium, color: colors.text },
  feedbackButton: {
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    backgroundColor: "#EEF2FF",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  feedbackButtonText: { ...typography.caption, color: colors.primary },
});
