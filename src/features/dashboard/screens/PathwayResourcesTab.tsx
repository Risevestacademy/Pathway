import React from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { ErrorState } from "@shared/components/ErrorState";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import type { PathwayMetadataDto, PathwayProgressScreenDataDto } from "../types";
import { formatCompletionDate } from "../utils/formatCompletionDate";
import { updateProgressItem } from "../api/dashboardMutations";
import { getPathwayProgressSnapshot, usePathwayResources, type usePathwayProgress } from "../hooks/useDashboardQueries";

type Query = ReturnType<typeof usePathwayProgress>;
type Navigation = NativeStackNavigationProp<RootStackParamList, "PathwayDetail">;
type Props = { pathwayId: string; careerTitle: string; pathway: PathwayMetadataDto; query: Query; navigation: Navigation; onShowQuiz?: (stageId: string, stageTitle: string) => void };
type StepCompleteInfo = { title: string; stepNumber: number; resourceTitle: string; taskDone: boolean; completed: number; total: number; nextTitle: string | null; nextStepId: string | null };

export function PathwayResourcesTab({ pathwayId, careerTitle, pathway, query, navigation, onShowQuiz }: Props) {
  const resourcesQuery = usePathwayResources(pathwayId);
  const cached = getPathwayProgressSnapshot(pathwayId);
  const data: PathwayProgressScreenDataDto | null = query.data && resourcesQuery.data ? { progress: query.data, resources: resourcesQuery.data, tasks: cached?.tasks ?? { pathwayId, stages: [] } } : null;
  const [stageIndex, setStageIndex] = React.useState(0);
  const [saving, setSaving] = React.useState<Record<string, boolean>>({});
  const [failed, setFailed] = React.useState<Record<string, boolean>>({});
  const [sheet, setSheet] = React.useState<StepCompleteInfo | null>(null);
  const stages = data?.resources.stages ?? [];
  const activeStage = stages[stageIndex];

  const toggle = async (stepId: string, resourceId: string, desired: boolean, retry = false) => {
    if (!data || saving[resourceId]) return false;
    setSaving((previous) => ({ ...previous, [resourceId]: true }));
    setFailed((previous) => ({ ...previous, [resourceId]: false }));
    try {
      const before = data.resources.stages.flatMap((stage) => stage.steps).find((step) => step.id === stepId)?.resources ?? [];
      const alreadyStepComplete = data.progress.completedSteps.some((item) => item.id === stepId);
      const becomesStepComplete = desired && !alreadyStepComplete && before.length > 0 && before.every((resource) => resource.id === resourceId || resource.isCompleted);
      const wrote = await updateProgressItem(pathwayId, pathway, "resource", resourceId, desired);
      if (!wrote) return false;
      if (becomesStepComplete) {
        try {
          await updateProgressItem(pathwayId, pathway, "step", stepId, true);
          const updated = data.resources.stages.flatMap((stage) => stage.steps).find((step) => step.id === stepId);
          const task = data.tasks.stages.flatMap((stage) => stage.steps).find((step) => step.id === stepId)?.tasks[0];
          const current = data.progress.progress.completed + 1;
          const orderedSteps = pathway.stages.flatMap((stage) => stage.steps).sort((a, b) => a.order - b.order);
          const currentIndex = orderedSteps.findIndex((item) => item.id === stepId);
          const next = currentIndex >= 0 ? orderedSteps[currentIndex + 1] : undefined;
          setSheet({ title: updated?.title ?? "Step", stepNumber: pathway.stages.flatMap((stage) => stage.steps).find((item) => item.id === stepId)?.order ?? 1, resourceTitle: before.find((resource) => resource.id === resourceId)?.title ?? "Resource", taskDone: Boolean(task?.isCompleted), completed: Math.min(data.progress.progress.total, current), total: data.progress.progress.total, nextTitle: next?.title ?? null, nextStepId: next?.id ?? null });
        } catch (error) {
          await updateProgressItem(pathwayId, pathway, "resource", resourceId, false).catch(() => undefined);
          throw error;
        }
      }
      return true;
    } catch {
      setFailed((previous) => ({ ...previous, [resourceId]: true }));
      if (retry) Alert.alert("Could not save your change", "Please try again.");
      return false;
    } finally {
      setSaving((previous) => ({ ...previous, [resourceId]: false }));
    }
  };

  const retryFailed = () => {
    const id = Object.keys(failed).find((key) => failed[key]);
    if (!id || !data) return;
    for (const stage of data.resources.stages) for (const step of stage.steps) {
      const resource = step.resources.find((item) => item.id === id);
      if (resource) { void toggle(step.id, id, !resource.isCompleted, true); return; }
    }
  };

  const undoResource = async (stepId: string, resourceId: string) => {
    const completedStep = data?.progress.completedSteps.some((step) => step.id === stepId) ?? false;
    if (completedStep) {
      try { await updateProgressItem(pathwayId, pathway, "step", stepId, false); } catch { return; }
    }
    const undone = await toggle(stepId, resourceId, false);
    if (!undone && completedStep) {
      await updateProgressItem(pathwayId, pathway, "step", stepId, true).catch(() => undefined);
    }
  };

  if ((query.status === "loading" || resourcesQuery.status === "loading") && !data) return <View style={styles.loading} testID="resources-loading"><ActivityIndicator color={colors.primary} /><Text style={styles.body}>Loading resources…</Text></View>;
  if (resourcesQuery.status === "error" && !resourcesQuery.data) return <>
    <ErrorState title="We couldn't load resources" message={resourcesQuery.errorMessage ?? "Please try again."} onRetry={() => void resourcesQuery.retry()} />
    {__DEV__ ? <Text style={styles.muted} testID="resources-dev-error">{`Status: ${resourcesQuery.errorStatus ?? "unknown"} · ${resourcesQuery.debugErrorMessage ?? resourcesQuery.errorMessage ?? "Unknown error"}`}</Text> : null}
  </>;
  if (query.status === "error" && !query.data) return <ErrorState title="We couldn't load progress" message={query.errorMessage ?? "Please try again."} onRetry={() => void query.retry()} />;
  if (!data || stages.length === 0) return <View style={styles.empty}><Text style={styles.heading}>No resources yet</Text></View>;

  return <>
    <ScrollView contentContainerStyle={styles.content} testID="pathway-resources-tab">
      {Object.values(failed).some(Boolean) ? <View style={styles.errorBanner} accessibilityRole="alert"><Text style={styles.errorText}>Could not save your change</Text><Pressable accessibilityRole="button" accessibilityLabel="Retry failed resource save" onPress={retryFailed} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="tablist">
        {stages.map((stage, index) => { const progress = data.progress.stages.find((item) => item.id === stage.id)?.progress ?? stage.progress; return <Pressable key={stage.id} accessibilityRole="tab" accessibilityState={{ selected: index === stageIndex }} onPress={() => setStageIndex(index)} style={[styles.chip, index === stageIndex && styles.chipSelected]}><Text style={[styles.chipTitle, index === stageIndex && styles.selectedText]}>{stage.title}</Text><Text style={styles.chipCount}>{progress.completed} of {progress.total}</Text></Pressable>; })}
      </ScrollView>
      {activeStage ? <>
        <Text style={styles.heading}>{activeStage.title}</Text>
        <Text style={styles.body}>{activeStage.progress.completed} of {activeStage.progress.total} steps complete</Text>
        {activeStage.steps.map((step, index) => {
          const liveStep = data.resources.stages.flatMap((stage) => stage.steps).find((item) => item.id === step.id) ?? step;
          const done = data.progress.completedSteps.some((item) => item.id === step.id);
          const ticked = liveStep.resources.filter((item) => item.isCompleted).length;
          const stepStatus = done ? "Complete" : ticked ? `${ticked} of ${liveStep.resources.length} ticked` : "Not started";
          const taskCount = data.tasks.stages.flatMap((stage) => stage.steps).find((item) => item.id === step.id)?.tasks.length ?? 0;
          return <View key={step.id} style={styles.stepCard}>
            <View style={styles.stepHeading}><View style={[styles.stepNumber, done && styles.stepNumberDone]}><Text style={styles.stepNumberText}>{index + 1}</Text></View><View style={styles.flex}><Text style={styles.stepTitle}>Step {index + 1} · {step.title}</Text><Text style={styles.muted}>{step.resources.length} {step.resources.length === 1 ? "resource" : "resources"} and {taskCount} {taskCount === 1 ? "practical" : "practicals"}</Text><Text style={[styles.statusPill, done ? styles.donePill : ticked > 0 ? styles.activePill : styles.notStarted]}>{stepStatus}</Text></View></View>
            {step.resources.map((resource) => <View key={resource.id} style={styles.resourceRow}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: resource.isCompleted, disabled: Boolean(saving[resource.id]), busy: Boolean(saving[resource.id]) }} accessibilityLabel={`I have done ${resource.title}`} disabled={Boolean(saving[resource.id])} onPress={() => void toggle(step.id, resource.id, !resource.isCompleted)} style={[styles.checkbox, resource.isCompleted && styles.checked]}><Text style={styles.checkText}>{resource.isCompleted ? "✓" : ""}</Text></Pressable>
              <View style={styles.flex}><Text style={styles.resourceTitle}>{resource.title}</Text><Text style={styles.muted}>by {resource.provider}</Text><View style={styles.tags}><Text style={styles.tag}>{resource.type === "COURSE" ? "Course" : resource.type}</Text>{typeof resource.estimatedWeeks === "number" ? <Text style={styles.tag}>{resource.estimatedWeeks} {resource.estimatedWeeks === 1 ? "week" : "weeks"}</Text> : null}<Text style={[styles.tag, resource.costStatus === "FREE" ? styles.freeTag : styles.paidTag]}>{resource.costStatus === "FREE" ? "Free" : resource.costStatus === "PAID" ? "Paid" : "Price varies"}</Text>{resource.lastCheckedDate && formatCompletionDate(resource.lastCheckedDate) ? <Text style={styles.muted}>Checked {formatCompletionDate(resource.lastCheckedDate)}</Text> : null}</View>
                <Pressable accessibilityRole="button" onPress={() => navigation.navigate("ResourceDetail", { pathwayId, resourceId: resource.id, stepId: step.id, stageTitle: activeStage.title, stepTitle: step.title, careerTitle })} style={styles.secondaryButton}><Text style={styles.secondaryText}>View details</Text></Pressable>
              </View>
            </View>)}
            {step.resources.some((resource) => resource.isCompleted) ? <View style={styles.completedRow}><Text style={styles.muted}>Marked complete by you on {formatCompletionDate(step.resources.find((resource) => resource.isCompleted)?.completedAt ?? null) ?? "an earlier date"}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Undo completion for ${step.title}`} onPress={() => { const completedResource = step.resources.find((resource) => resource.isCompleted); if (completedResource) void undoResource(step.id, completedResource.id); }}><Text style={styles.undo}>Undo</Text></Pressable></View> : null}
          </View>;
        })}
        <View style={styles.quizCard}><Text style={styles.cardTitle}>{activeStage.title} quiz</Text><Text style={styles.body}>A self-check and not a certificate. It does not lock or unlock anything.</Text><Pressable accessibilityRole="button" onPress={() => onShowQuiz?.(activeStage.id, activeStage.title)} style={styles.secondaryButton}><Text style={styles.secondaryText}>Take quiz</Text></Pressable></View>
      </> : null}
      {data.resources.optionalPaidCourses.length ? <View style={styles.paidSection}><Text style={styles.heading}>Optional: paid courses to go further</Text><Text style={styles.muted}>Not part of your steps</Text><Text style={styles.body}>Every step above can be finished for free. These courses are extra if you want more depth and can afford them. Your progress never depends on them.</Text>{data.resources.optionalPaidCourses.map((course) => <View key={course.id} style={styles.paidCard}><Text style={styles.tag}>Paid</Text><Text style={styles.cardTitle}>{course.title}</Text><Text style={styles.muted}>by {course.provider}</Text><Text style={styles.muted}>Price on the provider’s site{course.lastCheckedDate && formatCompletionDate(course.lastCheckedDate) ? ` · checked ${formatCompletionDate(course.lastCheckedDate)}` : ""}</Text></View>)}<Pressable accessibilityRole="button" onPress={() => navigation.navigate("Opportunities")} style={styles.secondaryButton}><Text style={styles.secondaryText}>See courses in Opportunities</Text></Pressable><Text style={styles.muted}>Pathway does not sell courses or take payment. Prices are set by each provider.</Text></View> : null}
    </ScrollView>
    {sheet ? <View style={styles.sheetBackdrop}><View style={styles.sheet} accessibilityViewIsModal><Text style={styles.sheetTitle}>Step {sheet.stepNumber} complete</Text><Text style={styles.body}>{sheet.title}. You marked this step complete.</Text><View style={styles.sheetState}><Text style={styles.body}>✓  Resource: {sheet.resourceTitle}</Text><Text style={styles.body}>{sheet.taskDone ? "✓  Practical complete" : "○  Practical: not ticked. You can still do it later."}</Text></View><Text style={styles.cardTitle}>{sheet.completed} of {sheet.total} steps complete</Text><Pressable accessibilityRole="button" onPress={() => setSheet(null)} style={styles.secondaryButton}><Text style={styles.secondaryText}>Stay here</Text></Pressable>{sheet.nextTitle ? <Pressable accessibilityRole="button" onPress={() => { setSheet(null); if (sheet.nextStepId) navigation.navigate("LearningStep", { stepId: sheet.nextStepId }); }} style={styles.primaryButton}><Text style={styles.primaryText}>Next Step: {sheet.nextTitle}</Text></Pressable> : null}<Text style={styles.muted}>Progress is self-reported. You can undo this any time.</Text></View></View> : null}
  </>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }, loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md }, empty: { padding: spacing.xl }, chips: { gap: spacing.sm, paddingVertical: spacing.sm }, chip: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md }, chipSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary }, chipTitle: { ...typography.bodyMedium, color: colors.text }, chipCount: { ...typography.caption, color: colors.textSecondary }, selectedText: { color: colors.primary }, heading: { ...typography.sectionTitle, color: colors.text, marginTop: spacing.sm }, body: { ...typography.body, color: colors.textSecondary }, muted: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs }, stepCard: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: "hidden", marginTop: spacing.sm }, stepHeading: { flexDirection: "row", gap: spacing.md, padding: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, stepNumber: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft }, stepNumberDone: { backgroundColor: colors.primary }, stepNumberText: { ...typography.bodyMedium, color: colors.primaryDark }, flex: { flex: 1 }, stepTitle: { ...typography.bodyMedium, color: colors.text }, statusPill: { alignSelf: "flex-start", overflow: "hidden", borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, marginTop: spacing.sm, ...typography.caption }, donePill: { backgroundColor: "#D1FAE5", color: "#047857" }, activePill: { backgroundColor: colors.primarySoft, color: colors.primaryDark }, notStarted: { backgroundColor: colors.background, color: colors.textSecondary }, resourceRow: { flexDirection: "row", gap: spacing.md, padding: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, checkbox: { width: 36, height: 36, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.textTertiary, alignItems: "center", justifyContent: "center", marginTop: spacing.xs }, checked: { borderColor: colors.primary, backgroundColor: colors.primary }, checkText: { color: colors.surface, fontSize: 22 }, resourceTitle: { ...typography.bodyMedium, color: colors.text }, tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, alignItems: "center", marginTop: spacing.sm }, tag: { ...typography.caption, color: colors.primaryDark, backgroundColor: colors.primarySoft, overflow: "hidden", borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }, freeTag: { color: "#047857", backgroundColor: "#D1FAE5" }, paidTag: { color: "#92400E", backgroundColor: "#FEF3C7" }, secondaryButton: { minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, marginTop: spacing.md }, secondaryText: { ...typography.bodyMedium, color: colors.text }, completedRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, backgroundColor: colors.background }, undo: { ...typography.bodyMedium, color: colors.primary, textDecorationLine: "underline" }, quizCard: { gap: spacing.sm, backgroundColor: colors.primarySoft, borderRadius: radius.lg, padding: spacing.lg, marginTop: spacing.md }, cardTitle: { ...typography.bodyMedium, color: colors.text }, paidSection: { gap: spacing.md, marginTop: spacing.lg }, paidCard: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm }, errorBanner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#FEF2F2", borderColor: "#FECACA", borderWidth: 1, borderRadius: radius.lg, padding: spacing.md }, errorText: { ...typography.bodyMedium, color: colors.danger, flex: 1 }, retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md }, retryText: { ...typography.bodyMedium, color: colors.text }, sheetBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.38)", justifyContent: "flex-end" }, sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxxl }, sheetTitle: { ...typography.sectionTitle, color: colors.text, textAlign: "center" }, sheetState: { backgroundColor: colors.background, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm }, primaryButton: { minHeight: 48, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md }, primaryText: { ...typography.bodyMedium, color: colors.surface, textAlign: "center" },
});

