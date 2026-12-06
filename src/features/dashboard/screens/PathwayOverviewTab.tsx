import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Card } from "@shared/components/Card";
import { EmptyState } from "@shared/components/EmptyState";
import { ErrorState } from "@shared/components/ErrorState";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import type { DashboardQuerySnapshot } from "../hooks/useDashboardQueries";
import type { PathwayMetadataDto, PathwayProgressResponseDto } from "../types";

interface Props {
  pathway: PathwayMetadataDto;
  progressQuery: DashboardQuerySnapshot<PathwayProgressResponseDto> & { retry: () => void };
  onOpenStep: (stepId: string) => void;
  onShowProgress: () => void;
}

function StageStatus({ completed, total }: { completed: number; total: number }) {
  const status = total > 0 && completed >= total ? "Done" : completed > 0 ? "In Progress" : "Not started";
  return (
    <View style={[styles.statusBadge, status === "Done" ? styles.done : status === "In Progress" ? styles.inProgress : styles.notStarted]}>
      <Text style={[styles.statusText, status === "Done" ? styles.doneText : status === "In Progress" ? styles.inProgressText : styles.notStartedText]}>{status}</Text>
    </View>
  );
}

export function PathwayOverviewTab({ pathway, progressQuery, onOpenStep, onShowProgress }: Props) {
  const data = progressQuery.data;
  if (progressQuery.status === "loading" && !data) {
    return <View style={styles.centered} testID="overview-loading"><ActivityIndicator color={colors.primary} /><Text style={styles.body}>Loading your roadmap…</Text></View>;
  }
  if (progressQuery.status === "error" && !data) {
    return <ErrorState title="We couldn't load your roadmap" message={progressQuery.errorMessage ?? "Please try again."} onRetry={progressQuery.retry} />;
  }
  if (!data) return <EmptyState icon="map-outline" title="No roadmap available" message="Try again to load this pathway." />;

  const progress = data;
  const nextStep = progress.nextStep;
  const isFinished = nextStep === null;
  const nextStepNumber = nextStep?.order ?? 1;
  const nextStage = nextStep && pathway.stages.find((stage) => stage.id === nextStep.stage.id);
  const nextStepDetails = nextStage?.steps.find((step) => step.id === nextStep?.id);
  const resourceCount = nextStepDetails?.resources.length ?? 0;
  const taskCount = nextStepDetails?.tasks.length ?? 0;

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {isFinished ? (
        <View style={styles.finishedCard}>
          <Text style={styles.finishedTitle}>You finished your pathway</Text>
          <Text style={styles.finishedCopy}>You marked all {progress.progress.total} steps complete. This is your own record, not a certificate.</Text>
          <Pressable accessibilityRole="button" onPress={onShowProgress} style={styles.finishedButton}>
            <Text style={styles.finishedButtonText}>See your progress</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.upNextCard}>
          <Text style={styles.accentLabel}>Up next</Text>
          <Text style={styles.nextTitle}>Step {nextStepNumber} · {nextStep?.title}</Text>
          <Text style={styles.body}>{nextStep?.stage.title} · {resourceCount} {resourceCount === 1 ? "resource" : "resources"} and {taskCount} practice {taskCount === 1 ? "task" : "tasks"}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`${progress.progress.completed === 0 ? "Start" : "Continue"} step ${nextStepNumber}`} onPress={() => nextStep && onOpenStep(nextStep.id)} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>{progress.progress.completed === 0 ? "Start" : "Continue"} step {nextStepNumber}</Text>
          </Pressable>
        </View>
      )}

      <Card style={styles.roadmapCard}>
        <View style={styles.cardIntro}>
          <Text style={styles.cardTitle}>Your roadmap</Text>
          <Text style={styles.body}>Do the steps in order. Later steps build on earlier ones, but you can look ahead.</Text>
        </View>
        {pathway.stages.map((stage, index) => {
          const progressStage = progress.stages.find((item) => item.id === stage.id);
          const completed = progressStage?.progress.completed ?? stage.progress?.completed ?? 0;
          const total = progressStage?.progress.total ?? stage.progress?.total ?? stage.steps.length;
          const percentage = progressStage?.progress.percentage ?? stage.progress?.percentage ?? 0;
          const quiz = progressStage?.quiz;
          const quizLabel = quiz?.score
            ? `Quiz ${quiz.score.correct} of ${quiz.score.total}`
            : quiz?.status === "NOT_TAKEN"
              ? "Quiz not taken"
              : quiz?.status === "TAKEN"
                ? "Quiz taken"
                : quiz === null
                  ? null
                  : "Quiz status unavailable";
          return (
            <View key={stage.id} style={[styles.stage, index > 0 && styles.stageBorder]}>
              <View style={styles.stageHeading}>
                <View style={styles.stageNumber}><Text style={styles.stageNumberText}>{stage.order}</Text></View>
                <Text style={styles.stageTitle}>{stage.title}</Text>
                <StageStatus completed={completed} total={total} />
              </View>
              {stage.description ? <Text style={styles.body}>{stage.description}</Text> : null}
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.max(0, Math.min(100, percentage)) }} style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(100, percentage))}%` }]} />
              </View>
              <View style={styles.stageFooter}>
                <Text style={styles.body}>{completed} of {total} steps complete</Text>
                {quizLabel ? <View style={styles.quizChip}><Text style={styles.quizText}>{quizLabel}</Text></View> : null}
              </View>
            </View>
          );
        })}
      </Card>

      <Card style={styles.overallCard}>
        <View style={styles.overallHeading}>
          <Text style={styles.cardTitle}>Overall progress</Text>
          {progress.progress.selfReported ? <View style={styles.selfReported}><Text style={styles.selfReportedText}>Self-reported</Text></View> : null}
        </View>
        <Text style={styles.overallCount}>{progress.progress.completed} of {progress.progress.total} steps complete</Text>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.max(0, Math.min(100, progress.progress.percentage)) }} style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(100, progress.progress.percentage))}%` }]} />
        </View>
        <Text style={styles.body}>Progress counts the steps you mark complete. We do not check that you finished them.</Text>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  body: { ...typography.body, color: colors.textSecondary },
  upNextCard: { padding: spacing.lg, gap: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: "#E9DDFE", backgroundColor: "#F7F0FF" },
  accentLabel: { ...typography.sectionTitle, color: colors.primaryDark },
  nextTitle: { ...typography.sectionTitle, color: colors.text },
  primaryButton: { minHeight: 52, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.lg },
  primaryButtonText: { ...typography.button, color: colors.surface },
  finishedCard: { padding: spacing.lg, gap: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: "#B7EFD5", backgroundColor: "#EFFAF4" },
  finishedTitle: { ...typography.title, color: colors.text },
  finishedCopy: { ...typography.body, color: colors.textSecondary },
  finishedButton: { minHeight: 52, borderRadius: radius.md, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  finishedButtonText: { ...typography.button, color: colors.text },
  roadmapCard: { padding: 0, overflow: "hidden" },
  cardIntro: { padding: spacing.lg, gap: spacing.sm },
  cardTitle: { ...typography.title, color: colors.text },
  stage: { padding: spacing.lg, gap: spacing.md },
  stageBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  stageHeading: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  stageNumber: { minWidth: 36, height: 36, paddingHorizontal: spacing.xs, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  stageNumberText: { ...typography.bodyMedium, color: colors.primaryDark },
  stageTitle: { ...typography.sectionTitle, color: colors.text, flex: 1 },
  statusBadge: { paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  statusText: { ...typography.caption, fontWeight: "600" },
  done: { backgroundColor: "#C9F3DF" },
  doneText: { color: "#087443" },
  inProgress: { backgroundColor: "#D9F0FF" },
  inProgressText: { color: "#0868A8" },
  notStarted: { backgroundColor: "#F1F1F1" },
  notStartedText: { color: colors.textSecondary },
  progressTrack: { height: 10, borderRadius: radius.pill, backgroundColor: "#ECECEC", overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.primary },
  stageFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  quizChip: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md, backgroundColor: "#F5EEFF" },
  quizText: { ...typography.bodyMedium, color: colors.primaryDark },
  overallCard: { gap: spacing.md },
  overallHeading: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  selfReported: { backgroundColor: "#F1F1F1", borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  selfReportedText: { ...typography.bodyMedium, color: colors.textSecondary },
  overallCount: { ...typography.title, color: colors.text },
});
