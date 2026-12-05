import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ApiRequestError } from "@shared/api/client";
import { Card } from "@shared/components/Card";
import { EmptyState } from "@shared/components/EmptyState";
import { ErrorState } from "@shared/components/ErrorState";
import { PrimaryButton } from "@shared/components/PrimaryButton";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { skillsAssessmentApi } from "../api/skillsAssessmentApi";
import type {
  MySkillsAssessmentDto,
  SaveSkillsAssessmentResultDto,
  SkillAssessmentStatus,
} from "../types";

const ASSESSMENT_CHOICES: { status: SkillAssessmentStatus; label: string }[] = [
  { status: "HAVE", label: "Have" },
  { status: "DONT_HAVE", label: "Not yet" },
  { status: "NOT_SURE", label: "Not sure" },
];

function getAssessmentError(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "Your session has expired. Please sign in again.";
    if (error.status === 404) return "Choose an active pathway before starting a skill assessment.";
    if (error.kind === "network") {
      return "Unable to connect. Check your internet connection and try again.";
    }
  }
  return fallback;
}

export function SkillsAssessmentContent({ onOpenStep }: { onOpenStep: (stepId: string) => void }) {
  const [assessment, setAssessment] = useState<MySkillsAssessmentDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadStatus, setLoadStatus] = useState<"loading" | "success" | "error">("loading");
  const [selections, setSelections] = useState<Record<string, SkillAssessmentStatus | null>>({});
  const [result, setResult] = useState<SaveSkillsAssessmentResultDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    skillsAssessmentApi
      .getAssessment()
      .then((response) => {
        if (isCurrent) {
          setAssessment(response);
          setSelections(
            Object.fromEntries(
              response.stages.flatMap((stage) =>
                stage.skills.map((skill) => [skill.skillId, skill.status]),
              ),
            ),
          );
          setLoadStatus("success");
        }
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setLoadError(
            getAssessmentError(error, "We couldn't load your skill assessment. Please try again."),
          );
          setLoadStatus("error");
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [loadVersion]);

  const allSkills = useMemo(
    () => assessment?.stages.flatMap((stage) => stage.skills) ?? [],
    [assessment],
  );
  const answeredCount = allSkills.filter((skill) => selections[skill.skillId] !== null).length;
  const canSave = allSkills.length > 0 && answeredCount === allSkills.length && !isSaving;

  const saveAssessment = async () => {
    if (!assessment || !canSave) return;
    setIsSaving(true);
    setActionError(null);
    try {
      const saved = await skillsAssessmentApi.saveAssessment(
        allSkills.map((skill) => {
          const status = selections[skill.skillId];
          if (status === "HAVE") {
            return { skillId: skill.skillId, status, rating: skill.rating ?? 0 };
          }
          if (status === "DONT_HAVE" || status === "NOT_SURE") {
            return { skillId: skill.skillId, status };
          }
          throw new Error(`Missing assessment status for skill ${skill.skillId}`);
        }),
      );
      setResult(saved);
    } catch (error) {
      setActionError(
        getAssessmentError(error, "Your answers couldn't be saved. Please try again."),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const resetAssessment = () => {
    Alert.alert(
      "Reset skill assessment?",
      "This will clear your saved answers for the active pathway.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setIsSaving(true);
              setActionError(null);
              try {
                await skillsAssessmentApi.resetAssessment();
                setSelections(Object.fromEntries(allSkills.map((skill) => [skill.skillId, null])));
                setResult(null);
              } catch (error) {
                setActionError(
                  getAssessmentError(error, "We couldn't reset your assessment. Please try again."),
                );
              } finally {
                setIsSaving(false);
              }
            })();
          },
        },
      ],
    );
  };

  if (loadStatus === "loading") {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.body}>Loading skill assessment…</Text>
      </View>
    );
  }

  if (loadStatus === "error") {
    return (
      <ErrorState
        title="Skill assessment unavailable"
        message={loadError ?? "Please try again."}
        onRetry={() => {
          setLoadStatus("loading");
          setLoadError(null);
          setLoadVersion((version) => version + 1);
        }}
      />
    );
  }

  if (result) {
    return (
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Your skill assessment</Text>
        <Text style={styles.body}>
          {result.allGapsClosed
            ? "Great work — you've closed all identified skill gaps."
            : result.startStepTitle
              ? `Start with ${result.startStepTitle}.`
              : "Your assessment results are ready."}
        </Text>
        <View style={styles.statsRow}>
          <Card style={styles.statCard}>
            <Text style={styles.statCount}>{result.stats.have}</Text>
            <Text style={styles.statLabel}>Have</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statCount}>{result.stats.dontHave}</Text>
            <Text style={styles.statLabel}>Not yet</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statCount}>{result.stats.notSure}</Text>
            <Text style={styles.statLabel}>Not sure</Text>
          </Card>
        </View>
        {result.startStepTitle ? (
          <Card style={styles.recommendation}>
            <Text style={styles.stageTitle}>Suggested starting point</Text>
            <Text style={styles.skillName}>{result.startStepTitle}</Text>
            {result.startStepDescription ? (
              <Text style={styles.body}>{result.startStepDescription}</Text>
            ) : null}
            {result.startStepId ? (
              <PrimaryButton
                title="Open suggested step"
                onPress={() => {
                  if (result.startStepId) onOpenStep(result.startStepId);
                }}
              />
            ) : null}
          </Card>
        ) : null}
        {result.gaps.length > 0 ? (
          <View style={styles.gaps}>
            <Text style={styles.stageTitle}>Skills to work on</Text>
            {result.gaps.map((gap) => (
              <Card key={gap.skillId} style={styles.gapCard}>
                <Text style={styles.skillName}>{gap.skillName}</Text>
                <Text style={styles.body}>
                  Step {gap.stepOrder}: {gap.stepTitle}
                </Text>
              </Card>
            ))}
          </View>
        ) : null}
        {actionError ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {actionError}
          </Text>
        ) : null}
        <PrimaryButton title="Edit assessment" onPress={() => setResult(null)} />
        <Pressable
          accessibilityRole="button"
          disabled={isSaving}
          onPress={resetAssessment}
          style={styles.resetButton}
        >
          <Text style={styles.resetText}>Reset assessment</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.title}>Skill Check</Text>
      <Text style={styles.body}>
        Review the skills in each pathway stage and choose the option that best describes you.
      </Text>
      {allSkills.length === 0 ? (
        <EmptyState
          icon="checkmark-circle-outline"
          title="No skills to assess"
          message="Skills will appear here when they're added to your active pathway."
        />
      ) : (
        <>
          <Text style={styles.progress}>
            {answeredCount} of {allSkills.length} skills answered
          </Text>
          {assessment?.stages.map((stage) => (
            <Card key={stage.stageId} style={styles.stageCard}>
              <Text style={styles.stageTitle}>
                Stage {stage.stageOrder}: {stage.stageTitle}
              </Text>
              {stage.skills.map((skill) => (
                <View key={skill.skillId} style={styles.skillRow}>
                  <Text style={styles.skillName}>{skill.skillName}</Text>
                  <View style={styles.choices}>
                    {ASSESSMENT_CHOICES.map((choice) => {
                      const selected = selections[skill.skillId] === choice.status;
                      return (
                        <Pressable
                          key={choice.status}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          onPress={() => {
                            setSelections((current) => ({
                              ...current,
                              [skill.skillId]: choice.status,
                            }));
                            setActionError(null);
                          }}
                          style={[styles.choice, selected && styles.choiceSelected]}
                        >
                          <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                            {choice.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
            </Card>
          ))}
          {actionError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {actionError}
            </Text>
          ) : null}
          <PrimaryButton
            title={isSaving ? "Saving…" : "Save assessment"}
            onPress={() => void saveAssessment()}
            disabled={!canSave}
            loading={isSaving}
          />
          <Pressable
            accessibilityRole="button"
            disabled={isSaving}
            onPress={resetAssessment}
            style={styles.resetButton}
          >
            <Text style={styles.resetText}>Reset assessment</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  loading: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  title: { ...typography.title, color: colors.text },
  body: { ...typography.body, color: colors.textSecondary },
  progress: { ...typography.caption, color: colors.primaryDark },
  stageCard: { gap: spacing.md },
  stageTitle: { ...typography.bodyMedium, color: colors.text },
  skillRow: {
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  skillName: { ...typography.bodyMedium, color: colors.text },
  choices: { flexDirection: "row", gap: spacing.xs },
  choice: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xs,
  },
  choiceSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  choiceText: { ...typography.caption, color: colors.textSecondary },
  choiceTextSelected: { color: colors.surface },
  error: { ...typography.body, color: colors.danger },
  resetButton: { alignItems: "center", paddingVertical: spacing.sm },
  resetText: {
    ...typography.caption,
    color: colors.textSecondary,
    textDecorationLine: "underline",
  },
  statsRow: { flexDirection: "row", gap: spacing.sm },
  statCard: { flex: 1, alignItems: "center", padding: spacing.md },
  statCount: { ...typography.sectionTitle, color: colors.primary },
  statLabel: { ...typography.caption, color: colors.textSecondary },
  recommendation: { gap: spacing.sm },
  gaps: { gap: spacing.sm },
  gapCard: { gap: spacing.xs },
});
