import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { PRIVACY_SECTIONS, TERMS_SECTIONS } from "../content/legalContent";

type Props = NativeStackScreenProps<RootStackParamList, "TermsPrivacy">;
type PolicyTab = "privacy" | "terms";

export function TermsPrivacyScreen({ navigation }: Props) {
  const [tab, setTab] = useState<PolicyTab>("privacy");
  const sections = tab === "privacy" ? PRIVACY_SECTIONS : TERMS_SECTIONS;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]} testID="terms-privacy-screen">
      <View style={styles.container}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backLabel}>‹  Back</Text>
        </Pressable>
        <Text style={styles.title}>Terms and privacy</Text>
        <Text style={styles.subtitle}>Effective date: November 30, 2026</Text>
        <View style={styles.tabs}>
          {(["privacy", "terms"] as const).map((value) => (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === value }}
              onPress={() => setTab(value)}
              style={[styles.tab, tab === value && styles.selectedTab]}
            >
              <Text style={[styles.tabText, tab === value && styles.selectedTabText]}>
                {value === "privacy" ? "Privacy policy" : "Terms of use"}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.draftNotice}>
          Draft for review. RiseVest should confirm the data-retention schedule and business
          address before publishing.
        </Text>
        <ScrollView contentContainerStyle={styles.policyContent}>
          {sections.map((section) => (
            <View key={section.title} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.sectionBody}>{section.body}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  container: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  backButton: {
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  backLabel: { ...typography.caption, color: colors.textSecondary },
  title: { ...typography.sectionTitle, color: colors.text, marginTop: spacing.md },
  subtitle: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  tabs: {
    flexDirection: "row",
    borderRadius: radius.md,
    backgroundColor: "#F3F4F6",
    padding: spacing.xs,
    marginTop: spacing.md,
  },
  tab: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  selectedTab: { backgroundColor: colors.surface },
  tabText: { ...typography.caption, color: colors.textSecondary },
  selectedTabText: { color: colors.text, fontWeight: "600" },
  draftNotice: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: "#FFF7ED",
  },
  policyContent: { paddingTop: spacing.md, paddingBottom: spacing.xl },
  section: { marginBottom: spacing.lg },
  sectionTitle: { ...typography.bodyMedium, color: colors.text, marginBottom: spacing.xs },
  sectionBody: { ...typography.caption, color: colors.textSecondary, lineHeight: 20 },
});
