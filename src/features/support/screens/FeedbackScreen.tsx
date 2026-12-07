import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { ApiRequestError } from "@shared/api/client";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import {
  feedbackApi,
  feedbackCategories,
  type FeedbackCategory,
} from "../api/feedbackApi";

type Props = NativeStackScreenProps<RootStackParamList, "Feedback">;

function feedbackErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 400) return "Please check your feedback and try again.";
    if (error.status === 401) return "Your session expired. Please sign in and try again.";
    if (error.status === 404) return "That item is no longer available. Try general feedback.";
    if (error.status === 429) return "Too many reports were sent. Please wait and try again.";
    if (error.kind === "network") {
      return "We couldn't connect. Check your internet connection and try again.";
    }
  }
  return "We couldn't send your feedback. Please try again.";
}

export function FeedbackScreen({ navigation, route }: Props) {
  const [category, setCategory] = useState<FeedbackCategory>("OTHER");
  const [description, setDescription] = useState(route.params?.initialDescription ?? "");
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const submit = async () => {
    const trimmedDescription = description.trim();
    if (!trimmedDescription || sending) return;

    setSending(true);
    setErrorMessage(null);
    try {
      const response = await feedbackApi.submit({
        category,
        description: trimmedDescription,
      });
      setSuccessMessage(response.message);
      setDescription("");
    } catch (error) {
      setErrorMessage(feedbackErrorMessage(error));
    } finally {
      setSending(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]} testID="feedback-screen">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backLabel}>‹  Back</Text>
        </Pressable>
        <Text style={styles.title}>Send feedback</Text>
        <Text style={styles.subtitle}>
          Tell us what is working and what is not. Your feedback helps us improve Pathway.
        </Text>

        {successMessage ? (
          <View style={styles.successCard} testID="feedback-success">
            <Text style={styles.successTitle}>Thank you for your feedback</Text>
            <Text style={styles.body}>{successMessage}</Text>
            <Text style={styles.body}>
              We can notify you about replies while you are signed in.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSuccessMessage(null)}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>Send another</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={styles.label}>What is this about?</Text>
            <View style={styles.categories}>
              {feedbackCategories.map((item) => (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: category === item.value }}
                  onPress={() => setCategory(item.value)}
                  style={[styles.category, category === item.value && styles.selectedCategory]}
                >
                  <Text
                    style={[
                      styles.categoryText,
                      category === item.value && styles.selectedCategoryText,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Your feedback</Text>
            <TextInput
              accessibilityLabel="Your feedback"
              multiline
              onChangeText={(value) => {
                setDescription(value);
                setErrorMessage(null);
              }}
              placeholder="Describe the issue or share your idea..."
              placeholderTextColor={colors.textTertiary}
              style={styles.input}
              textAlignVertical="top"
              value={description}
            />
            {errorMessage ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {errorMessage}
              </Text>
            ) : null}
            <Text style={styles.helper}>
              Please do not include passwords or sensitive personal information.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: sending || !description.trim(), busy: sending }}
              disabled={sending || !description.trim()}
              onPress={() => void submit()}
              style={[
                styles.submitButton,
                (sending || !description.trim()) && styles.disabledButton,
              ]}
            >
              {sending ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.submitButtonText}>Send feedback</Text>
              )}
            </Pressable>
          </>
        )}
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
  subtitle: { ...typography.body, color: colors.textSecondary, marginTop: spacing.xs },
  label: { ...typography.bodyMedium, color: colors.text, marginTop: spacing.lg },
  categories: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
  category: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedCategory: { borderColor: colors.primary, backgroundColor: "#EEF2FF" },
  categoryText: { ...typography.caption, color: colors.textSecondary },
  selectedCategoryText: { color: colors.primary, fontWeight: "600" },
  input: {
    minHeight: 160,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
    color: colors.text,
    backgroundColor: colors.surface,
    ...typography.body,
  },
  error: { ...typography.caption, color: colors.danger, marginTop: spacing.sm },
  helper: { ...typography.caption, color: colors.textTertiary, marginTop: spacing.sm },
  submitButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    marginTop: spacing.lg,
  },
  disabledButton: { opacity: 0.5 },
  submitButtonText: { ...typography.bodyMedium, color: colors.surface },
  successCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  successTitle: { ...typography.bodyMedium, color: colors.text },
  body: { ...typography.body, color: colors.textSecondary },
  secondaryButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
  secondaryButtonText: { ...typography.caption, color: colors.text },
});
