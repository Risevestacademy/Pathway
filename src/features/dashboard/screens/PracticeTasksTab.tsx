import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import ArrowDownIcon from "@app/assets/icons/arrow-down.svg";
import { ErrorState } from "@shared/components/ErrorState";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import type { PathwayMetadataDto, PathwayProgressScreenDataDto } from "../types";
import { getPathwayProgressSnapshot, usePathwayTasks, type usePathwayProgress } from "../hooks/useDashboardQueries";
import { updateProgressItem } from "../api/dashboardMutations";
import { formatCompletionDate } from "../utils/formatCompletionDate";

type Query = ReturnType<typeof usePathwayProgress>;
type Navigation = NativeStackNavigationProp<RootStackParamList, "PathwayDetail">;
type Props = { pathwayId: string; careerTitle: string; pathway: PathwayMetadataDto; query: Query; navigation: Navigation };

export function PracticeTasksTab({ pathwayId, careerTitle, pathway, query, navigation }: Props) {
  const tasksQuery = usePathwayTasks(pathwayId);
  const cached = getPathwayProgressSnapshot(pathwayId);
  const data: PathwayProgressScreenDataDto | null = query.data && tasksQuery.data ? { progress: query.data, resources: cached?.resources ?? { pathwayId, stages: [], optionalPaidCourses: [] }, tasks: tasksQuery.data } : null;
  const [stageIndex, setStageIndex] = React.useState(0);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});
  const [saving, setSaving] = React.useState<Record<string, boolean>>({});
  const [failed, setFailed] = React.useState<Record<string, boolean>>({});
  const stages = data?.tasks.stages ?? [];
  const selected = stages[stageIndex];

  const toggleTask = async (taskId: string, completed: boolean) => {
    if (!data || !pathway || saving[taskId]) return;
    setSaving((prev) => ({ ...prev, [taskId]: true }));
    setFailed((prev) => ({ ...prev, [taskId]: false }));
    try {
      await updateProgressItem(pathwayId, pathway, "task", taskId, completed);
    } catch {
      setFailed((prev) => ({ ...prev, [taskId]: true }));
    } finally {
      setSaving((prev) => ({ ...prev, [taskId]: false }));
    }
  };

  if ((query.status === "loading" || tasksQuery.status === "loading") && !data) return <View style={styles.center} testID="practice-tasks-loading"><ActivityIndicator color={colors.primary} /><Text style={styles.body}>Loading practicals…</Text></View>;
  if (tasksQuery.status === "error" && !tasksQuery.data) return <ErrorState title="We couldn't load practicals" message={tasksQuery.errorMessage ?? "Please try again."} onRetry={() => void tasksQuery.retry()} />;
  if (query.status === "error" && !query.data) return <ErrorState title="We couldn't load progress" message={query.errorMessage ?? "Please try again."} onRetry={() => void query.retry()} />;
  if (!data || !stages.length) return <View style={styles.empty} testID="practice-tasks-empty"><Text style={styles.heading}>No practicals yet</Text><Text style={styles.body}>Practicals will appear here when your roadmap has them.</Text></View>;
  return <ScrollView contentContainerStyle={styles.content} testID="practice-tasks-tab">
    {Object.values(failed).some(Boolean) ? <View style={styles.errorBanner} accessibilityRole="alert"><Text style={styles.errorText}>Could not save your change.</Text><Pressable accessibilityRole="button" onPress={() => { const taskId = Object.keys(failed).find((id) => failed[id]); const task = stages.flatMap((stage) => stage.steps.flatMap((step) => step.tasks)).find((item) => item.id === taskId); if (taskId && task) void toggleTask(taskId, !task.isCompleted); }} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="tablist">
      {stages.map((stage, index) => { const progress = data.progress.stages.find((item) => item.id === stage.id)?.progress ?? stage.progress; return <Pressable key={stage.id} accessibilityRole="tab" accessibilityState={{ selected: stageIndex === index }} onPress={() => setStageIndex(index)} style={[styles.chip, stageIndex === index && styles.chipSelected]}><Text style={[styles.chipTitle, stageIndex === index && styles.selected]}>{stage.title}</Text><Text style={styles.muted}>{progress.completed} of {progress.total}</Text></Pressable>; })}
    </ScrollView>
    {selected ? <><Text style={styles.heading}>{selected.title}</Text><Text style={styles.note}>Each task is a brief you can follow alone. Tick a task when you decide it is done. It is your own record.</Text>
      {selected.steps.map((step, index) => step.tasks.map((task) => {
        const live = data.tasks.stages.flatMap((stage) => stage.steps.flatMap((entry) => entry.tasks)).find((entry) => entry.id === task.id) ?? task;
        const isExpanded = Boolean(expanded[task.id]);
        return <View key={task.id} style={styles.taskCard}>
          <View style={styles.taskRow}>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={`Mark ${live.title} ${live.isCompleted ? "not done" : "done"}`} accessibilityState={{ checked: live.isCompleted, disabled: Boolean(saving[task.id]), busy: Boolean(saving[task.id]) }} disabled={Boolean(saving[task.id])} onPress={() => void toggleTask(task.id, !live.isCompleted)} style={[styles.checkbox, live.isCompleted && styles.checked]}><Text style={styles.checkMark}>{live.isCompleted ? "✓" : ""}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: isExpanded }} onPress={() => setExpanded((prev) => ({ ...prev, [task.id]: !prev[task.id] }))} style={styles.taskCopy}><Text style={styles.stepLabel}>Step {step.order || index + 1} · {step.title}</Text><Text style={styles.taskTitle}>{live.title}</Text><Text style={styles.muted}>{live.checklistChecked} of {live.checklistTotal} ticked · {live.isCompleted ? "Complete" : "Not started"}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${isExpanded ? "Collapse" : "Expand"} ${live.title}`} onPress={() => setExpanded((prev) => ({ ...prev, [task.id]: !prev[task.id] }))} style={styles.expand}>
              <ArrowDownIcon
                width={20}
                height={20}
                color={colors.primary}
                style={isExpanded ? styles.expandIconExpanded : undefined}
                accessible={false}
              />
            </Pressable>
          </View>
          {failed[task.id] ? <Text accessibilityRole="alert" style={styles.errorText}>Not saved. Try again above.</Text> : null}
          {live.isCompleted ? <View style={styles.completedRow}><Text style={styles.muted}>Marked complete by you on {formatCompletionDate(live.completedAt) ?? "an earlier date"}</Text><Pressable accessibilityRole="button" onPress={() => void toggleTask(task.id, false)}><Text style={styles.undo}>Undo</Text></Pressable></View> : null}
          {isExpanded ? <View style={styles.summary}><View style={styles.tags}><Text style={styles.tag}>Task</Text>{live.estimatedWeeks !== null ? <Text style={styles.tag}>{live.estimatedWeeks} {live.estimatedWeeks === 1 ? "week" : "weeks"}</Text> : null}</View><Text style={styles.body}>{live.goal}</Text><Pressable accessibilityRole="button" onPress={() => navigation.navigate("PracticeTaskDetail", { pathwayId, taskId: live.id, stageTitle: selected.title, stepTitle: step.title, stepOrder: step.order, careerTitle })} style={styles.details}><Text style={styles.detailsText}>View brief</Text></Pressable></View> : null}
        </View>;
      }))}
    </> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({ content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }, center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md }, empty: { padding: spacing.xl, gap: spacing.sm }, chips: { gap: spacing.sm, paddingVertical: spacing.sm }, chip: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md }, chipSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary }, chipTitle: { ...typography.bodyMedium, color: colors.text }, selected: { color: colors.primary }, heading: { ...typography.sectionTitle, color: colors.text }, note: { ...typography.body, color: colors.textSecondary, padding: spacing.md, backgroundColor: colors.background, borderRadius: radius.md }, body: { ...typography.body, color: colors.textSecondary }, muted: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs }, taskCard: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: "hidden" }, taskRow: { minHeight: 76, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md }, checkbox: { width: 36, height: 36, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.textTertiary, alignItems: "center", justifyContent: "center" }, checked: { borderColor: colors.primary, backgroundColor: colors.primary }, checkMark: { color: colors.surface, fontSize: 21 }, taskCopy: { flex: 1, minHeight: 44, justifyContent: "center" }, stepLabel: { ...typography.caption, color: colors.textSecondary }, taskTitle: { ...typography.bodyMedium, color: colors.text, marginTop: spacing.xs }, expand: { width: 40, height: 44, alignItems: "center", justifyContent: "center" }, expandIconExpanded: { transform: [{ rotate: "180deg" }] }, summary: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, padding: spacing.md, gap: spacing.md, backgroundColor: colors.background }, tags: { flexDirection: "row", gap: spacing.sm }, tag: { ...typography.caption, color: colors.primaryDark, backgroundColor: colors.primarySoft, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm, overflow: "hidden" }, details: { minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }, detailsText: { ...typography.bodyMedium, color: colors.text }, completedRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: spacing.md, paddingBottom: spacing.md }, undo: { ...typography.bodyMedium, color: colors.primary, textDecorationLine: "underline" }, errorBanner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#FEF2F2", borderColor: "#FECACA", borderWidth: 1, borderRadius: radius.lg, padding: spacing.md }, errorText: { ...typography.caption, color: colors.danger, flex: 1 }, retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md }, retryText: { ...typography.bodyMedium, color: colors.text } });
