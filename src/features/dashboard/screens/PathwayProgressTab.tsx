import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@features/auth/context/AuthContext";
import { Card } from "@shared/components/Card";
import { EmptyState } from "@shared/components/EmptyState";
import { ErrorState } from "@shared/components/ErrorState";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { activatePathway, updateProgressItem, type ProgressItemKind } from "../api/dashboardMutations";
import { dashboardApi } from "../api/dashboardApi";
import { useSavedPathways, usePathwayResources, usePathwayTasks, type usePathwayProgress } from "../hooks/useDashboardQueries";
import type { PathwayMetadataDto } from "../types";
import { formatCompletionDate } from "../utils/formatCompletionDate";

type Props = {
  pathway: PathwayMetadataDto;
  pathwayId: string;
  query: ReturnType<typeof usePathwayProgress>;
  onOpenStep: (stepId: string) => void;
  onSwitchPathway: (pathwayId: string, careerTitle: string) => void;
};
type CompletedTab = "Steps" | "Resources" | "Practice tasks";
type WriteIntent = { kind: ProgressItemKind; id: string; completed: boolean };
const COMPLETED_TABS: CompletedTab[] = ["Steps", "Resources", "Practice tasks"];

export function PathwayProgressTab({ pathway, pathwayId, query, onOpenStep, onSwitchPathway }: Props) {
  const { state } = useAuth();
  const userId = state.status === "authenticated" ? state.user.id : "anonymous";
  const savedQuery = useSavedPathways(userId);
  const [completedTab, setCompletedTab] = React.useState<CompletedTab>("Steps");
  const [pendingKey, setPendingKey] = React.useState<string | null>(null);
  const [failedIntent, setFailedIntent] = React.useState<WriteIntent | null>(null);
  const [isSwitching, setIsSwitching] = React.useState<string | null>(null);
  const [switchError, setSwitchError] = React.useState<string | null>(null);
  const resourcesQuery = usePathwayResources(pathwayId, completedTab === "Resources");
  const tasksQuery = usePathwayTasks(pathwayId, completedTab === "Practice tasks");

  const save = async (intent: WriteIntent) => {
    const key = `${intent.kind}:${intent.id}`;
    if (pendingKey) return;
    setPendingKey(key);
    setFailedIntent(null);
    try {
      await updateProgressItem(pathwayId, pathway, intent.kind, intent.id, intent.completed);
    } catch {
      setFailedIntent(intent);
    } finally {
      setPendingKey(null);
    }
  };

  const switchBack = async (careerId: string) => {
    setIsSwitching(careerId);
    setSwitchError(null);
    try {
      await activatePathway(userId, careerId);
      const active = await dashboardApi.getActivePathway();
      if (active.pathway?.id && active.career?.title) onSwitchPathway(active.pathway.id, active.career.title);
    } catch {
      setSwitchError("We couldn't switch pathways. Please try again.");
    } finally {
      setIsSwitching(null);
    }
  };

  if (query.status === "loading" && !query.data) {
    return <View style={styles.centered} testID="progress-loading"><ActivityIndicator color={colors.primary} /><Text style={styles.body}>Loading your progress…</Text></View>;
  }
  if (query.status === "error" && !query.data) {
    return <ErrorState title="We couldn't load your progress" message={query.errorMessage ?? "Please try again."} onRetry={() => void query.retry()} />;
  }
  if (!query.data) {
    return <EmptyState icon="bar-chart-outline" title="No progress available" message="Try again to load this pathway." />;
  }

  const progress = query.data;
  const resources = resourcesQuery.data ?? { pathwayId, stages: [], optionalPaidCourses: [] };
  const tasks = tasksQuery.data ?? { pathwayId, stages: [] };
  const total = progress.progress.total;
  const percent = Math.max(0, Math.min(100, progress.progress.percentage));
  const nextStep = progress.nextStep;
  const completedResources = resources.stages.flatMap((stage) => stage.steps.flatMap((step) => step.resources.map((resource) => ({ ...resource, stageTitle: stage.title, stepTitle: step.title })))).concat(resources.optionalPaidCourses.map((resource) => ({ ...resource, stageTitle: "Optional", stepTitle: "" }))).filter((resource) => resource.isCompleted).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  const completedTasks = tasks.stages.flatMap((stage) => stage.steps.flatMap((step) => step.tasks.map((task) => ({ ...task, stageTitle: stage.title, stepTitle: step.title })))).filter((task) => task.isCompleted).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {failedIntent ? (
        <View style={styles.saveBanner}>
          <View style={styles.saveMessage}><Ionicons name="alert-circle-outline" size={24} color={colors.danger} /><Text style={styles.saveTitle}>Could not save your change</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Retry saving your change" disabled={pendingKey !== null} onPress={() => void save(failedIntent)} style={styles.retryButton}><Text style={styles.retryText}>Retry</Text></Pressable>
        </View>
      ) : null}
      {query.errorMessage ? <Pressable accessibilityRole="button" onPress={() => void query.retry()}><Text accessibilityRole="alert" style={styles.inlineError}>Progress may be out of date. Tap to retry.</Text></Pressable> : null}

      <View style={styles.disclaimer}><Text style={styles.disclaimerText}>Progress is what you tell us. We do not check that you finished a step, and a quiz score is a self-check, not proof of skill.</Text></View>

      <Card style={styles.sectionCard}>
        <Text style={styles.cardTitle}>Stages</Text>
        {progress.stages.map((stage, index) => {
          const done = stage.progress.total > 0 && stage.progress.completed >= stage.progress.total;
          const status = done ? "Done" : stage.progress.completed > 0 ? "In progress" : "Not started";
          const quizLabel = stage.quiz?.score ? `Quiz ${stage.quiz.score.correct} of ${stage.quiz.score.total}` : stage.quiz?.status === "NOT_TAKEN" ? "Quiz not taken" : stage.quiz ? "Quiz taken" : "Quiz not taken";
          return (
            <View key={stage.id} style={[styles.stageRow, index > 0 && styles.divider]}>
              <View style={styles.stageHeading}><Text style={styles.stageTitle}>{stage.title}</Text><Text style={[styles.stageBadge, done && styles.doneBadge, status === "In progress" && styles.inProgressBadge]}>{status}</Text></View>
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: stage.progress.percentage }} style={styles.track}><View style={[styles.fill, { width: `${Math.max(0, Math.min(100, stage.progress.percentage))}%` }]} /></View>
              <View style={styles.stageFooter}><Text style={styles.body}>{stage.progress.completed} of {stage.progress.total} steps</Text><Text style={styles.quizChip}>{quizLabel}</Text></View>
            </View>
          );
        })}
      </Card>

      <Card style={styles.sectionCard}>
        <Text style={styles.cardTitle}>Completed</Text>
        <View style={styles.segmented} accessibilityRole="tablist">
          {COMPLETED_TABS.map((tab) => (
            <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: completedTab === tab }} onPress={() => setCompletedTab(tab)} style={[styles.segment, completedTab === tab && styles.segmentSelected]}>
              <Text style={[styles.segmentText, completedTab === tab && styles.segmentTextSelected]}>{tab}</Text>
            </Pressable>
          ))}
        </View>
        {completedTab === "Steps" ? (
          progress.completedSteps.length ? progress.completedSteps.map((step) => (
            <CompletedRow key={step.id} title={`Step ${step.order} · ${step.title}`} completedAt={step.completedAt} saving={pendingKey === `step:${step.id}`} onUndo={() => void save({ kind: "step", id: step.id, completed: false })} notSaved={failedIntent?.kind === "step" && failedIntent.id === step.id} />
          )) : <View style={styles.emptyCompleted}><Text style={styles.emptyTitle}>Nothing completed yet</Text><Text style={styles.body}>When you mark a step complete, it shows up here. Start with step 1.</Text><Pressable accessibilityRole="button" onPress={() => nextStep && onOpenStep(nextStep.id)} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Start step 1</Text></Pressable></View>
        ) : completedTab === "Resources" ? resourcesQuery.status === "loading" && !resourcesQuery.data ? <Text style={styles.emptyCategory}>Loading completed resources…</Text> : resourcesQuery.status === "error" && !resourcesQuery.data ? <Pressable accessibilityRole="button" onPress={() => void resourcesQuery.retry()}><Text accessibilityRole="alert" style={styles.inlineError}>Could not load completed resources. Tap to retry.</Text></Pressable> : (
          completedResources.length ? completedResources.map((item) => (
            <CompletedRow key={item.id} title={item.title} subtitle={item.stageTitle} completedAt={item.completedAt} saving={pendingKey === `resource:${item.id}`} onUndo={() => void save({ kind: "resource", id: item.id, completed: false })} notSaved={failedIntent?.kind === "resource" && failedIntent.id === item.id} />
          )) : <Text style={styles.emptyCategory}>Nothing completed yet</Text>
        ) : tasksQuery.status === "loading" && !tasksQuery.data ? <Text style={styles.emptyCategory}>Loading completed practice tasks…</Text> : tasksQuery.status === "error" && !tasksQuery.data ? <Pressable accessibilityRole="button" onPress={() => void tasksQuery.retry()}><Text accessibilityRole="alert" style={styles.inlineError}>Could not load completed practice tasks. Tap to retry.</Text></Pressable> : (
          completedTasks.length ? completedTasks.map((item) => (
            <CompletedRow key={item.id} title={item.title} subtitle={item.stageTitle} completedAt={item.completedAt} saving={pendingKey === `task:${item.id}`} onUndo={() => void save({ kind: "task", id: item.id, completed: false })} notSaved={failedIntent?.kind === "task" && failedIntent.id === item.id} />
          )) : <Text style={styles.emptyCategory}>Nothing completed yet</Text>
        )}
      </Card>

      {nextStep ? (
        <View style={styles.nextCard}>
          <Text style={styles.accentLabel}>Next up</Text>
          <Text style={styles.nextTitle}>Step {nextStep.order} · {nextStep.title}</Text>
          <Pressable accessibilityRole="button" onPress={() => onOpenStep(nextStep.id)} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Continue step {nextStep.order}</Text></Pressable>
        </View>
      ) : null}

      {savedQuery.status === "error" ? <ErrorState title="We couldn't load earlier pathways" message={savedQuery.errorMessage ?? "Please try again."} onRetry={() => void savedQuery.retry()} /> : null}
      {savedQuery.status === "success" && savedQuery.pathways.some((item) => !item.isActive) ? (
        <Card style={styles.sectionCard}>
          <Text style={styles.cardTitle}>Earlier pathways</Text>
          <Text style={styles.body}>You switched away from these. Your progress on each is kept, so switching back picks up where you left off.</Text>
          {savedQuery.pathways.filter((item) => !item.isActive).map((item, index) => (
            <View key={item.career.id} style={[styles.earlierRow, index > 0 && styles.divider]}>
              <View style={styles.earlierHeading}><Text style={styles.stageTitle}>{item.career.title}</Text><Text style={styles.pausedBadge}>Paused</Text></View>
              <Text style={styles.body}>{item.progress.completed} of {item.progress.total} steps complete</Text>
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: item.progress.percentage }} style={styles.track}><View style={[styles.fill, { width: `${Math.max(0, Math.min(100, item.progress.percentage))}%` }]} /></View>
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: isSwitching !== null }} disabled={isSwitching !== null} onPress={() => void switchBack(item.career.id)} style={styles.switchButton}><Text style={styles.switchText}>{isSwitching === item.career.id ? "Switching…" : "Switch back"}</Text></Pressable>
            </View>
          ))}
          {switchError ? <Text accessibilityRole="alert" style={styles.inlineError}>{switchError}</Text> : null}
        </Card>
      ) : null}
    </ScrollView>
  );
}

function CompletedRow({ title, subtitle, completedAt, saving, onUndo, notSaved }: { title: string; subtitle?: string; completedAt: string | null; saving: boolean; onUndo: () => void; notSaved: boolean }) {
  const date = formatCompletionDate(completedAt);
  return (
    <View style={styles.completedRow}>
      <View style={styles.checkIcon}><Ionicons name="checkmark" size={20} color={colors.surface} /></View>
      <View style={styles.completedCopy}>
        <View style={styles.completedHeading}><Text style={styles.completedTitle}>{title}</Text><Pressable accessibilityRole="button" disabled={saving} accessibilityState={{ disabled: saving, busy: saving }} onPress={onUndo} style={styles.undoButton}><Text style={styles.undoText}>{saving ? "Saving…" : "Undo"}</Text></Pressable></View>
        {subtitle ? <Text style={styles.caption}>{subtitle}</Text> : null}
        <Text style={styles.body}>{date ? `Marked complete by you on ${date}` : "Marked complete by you"}</Text>
        {notSaved ? <Text accessibilityRole="alert" style={styles.inlineError}>Not saved. Try again above.</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", gap: spacing.md },
  body: { ...typography.body, color: colors.textSecondary },
  disclaimer: { padding: spacing.lg, borderRadius: radius.lg, backgroundColor: "#F1F1F3" },
  disclaimerText: { ...typography.body, color: colors.text },
  sectionCard: { padding: 0, overflow: "hidden" },
  cardTitle: { ...typography.title, color: colors.text, padding: spacing.lg },
  stageRow: { padding: spacing.lg, gap: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  stageHeading: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  stageTitle: { ...typography.sectionTitle, color: colors.text, flex: 1 },
  stageBadge: { ...typography.bodyMedium, color: colors.textSecondary, backgroundColor: "#F1F1F1", borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  doneBadge: { color: "#087443", backgroundColor: "#C9F3DF" },
  inProgressBadge: { color: "#0868A8", backgroundColor: "#D9F0FF" },
  track: { height: 10, borderRadius: radius.pill, backgroundColor: "#ECECEC", overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colors.primary, borderRadius: radius.pill },
  stageFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  quizChip: { ...typography.bodyMedium, color: colors.primaryDark, backgroundColor: "#F5EEFF", borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  segmented: { marginHorizontal: spacing.lg, marginBottom: spacing.md, padding: 4, borderRadius: radius.pill, backgroundColor: "#F1F1F1", flexDirection: "row" },
  segment: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, paddingHorizontal: spacing.xs },
  segmentSelected: { backgroundColor: colors.surface },
  segmentText: { ...typography.bodyMedium, color: colors.textSecondary },
  segmentTextSelected: { color: colors.text },
  completedRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  checkIcon: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  completedCopy: { flex: 1, gap: spacing.xs },
  completedHeading: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  completedTitle: { ...typography.sectionTitle, color: colors.text, flex: 1 },
  undoButton: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "flex-end" },
  undoText: { ...typography.bodyMedium, color: colors.primaryDark, textDecorationLine: "underline" },
  caption: { ...typography.caption, color: colors.textSecondary },
  emptyCompleted: { alignItems: "center", padding: spacing.lg, gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  emptyTitle: { ...typography.sectionTitle, color: colors.text, textAlign: "center" },
  emptyCategory: { ...typography.body, color: colors.textSecondary, padding: spacing.xl, textAlign: "center" },
  primaryButton: { minHeight: 52, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.lg, width: "100%" },
  primaryButtonText: { ...typography.button, color: colors.surface },
  nextCard: { padding: spacing.lg, gap: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: "#E9DDFE", backgroundColor: "#F7F0FF" },
  accentLabel: { ...typography.sectionTitle, color: colors.primaryDark },
  nextTitle: { ...typography.sectionTitle, color: colors.text },
  earlierRow: { padding: spacing.lg, gap: spacing.md },
  earlierHeading: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  pausedBadge: { ...typography.bodyMedium, color: colors.textSecondary, backgroundColor: "#F1F1F1", borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  switchButton: { minHeight: 52, borderRadius: radius.md, borderColor: colors.border, borderWidth: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  switchText: { ...typography.button, color: colors.text },
  saveBanner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: "#FFF1EF", borderColor: "#F7B9B3", borderWidth: 2 },
  saveMessage: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  saveTitle: { ...typography.sectionTitle, color: colors.text, flexShrink: 1 },
  retryButton: { minHeight: 48, minWidth: 88, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderRadius: radius.md, borderColor: colors.border, borderWidth: 1 },
  retryText: { ...typography.button, color: colors.text },
  inlineError: { ...typography.body, color: colors.danger },
});
