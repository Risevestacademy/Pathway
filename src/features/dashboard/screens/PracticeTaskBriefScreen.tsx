import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { ErrorState } from "@shared/components/ErrorState";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { DashboardScreenFrame } from "../components/DashboardScreenFrame";
import { navigateToDashboardTab } from "../navigation";
import { usePathwayDetails, usePathwayProgress } from "../hooks/useDashboardQueries";
import { pathwayLearningApi } from "../api/pathwayLearningApi";
import { updateProgressItem } from "../api/dashboardMutations";
import type { PathwayTaskDetailDto } from "../types";
import { formatCompletionDate } from "../utils/formatCompletionDate";

type Props = NativeStackScreenProps<RootStackParamList, "PracticeTaskDetail">;

export function PracticeTaskBriefScreen({ navigation, route }: Props) {
  const { pathwayId, taskId, stageTitle, stepTitle, stepOrder, careerTitle } = route.params;
  const progressQuery = usePathwayProgress(pathwayId);
  const pathwayQuery = usePathwayDetails(pathwayId);
  const [task, setTask] = React.useState<PathwayTaskDetailDto | null>(null);
  const [status, setStatus] = React.useState<"loading" | "success" | "error">("loading");
  const [failedLoad, setFailedLoad] = React.useState("We couldn't load this task brief. Please try again.");
  const [open, setOpen] = React.useState({ hints: false, links: false, checklist: true });
  const [busyItems, setBusyItems] = React.useState<Record<string, boolean>>({});
  const [failedItems, setFailedItems] = React.useState<Record<string, boolean>>({});
  const [retryItems, setRetryItems] = React.useState<Record<string, boolean>>({});
  const [savingTask, setSavingTask] = React.useState(false);
  const [taskFailed, setTaskFailed] = React.useState(false);
  const locks = React.useRef(new Set<string>());

  const load = React.useCallback(async () => {
    setStatus("loading");
    try { setTask(await pathwayLearningApi.getTask(pathwayId, taskId)); setStatus("success"); }
    catch { setFailedLoad("We couldn't load this task brief. Please try again."); setStatus("error"); }
  }, [pathwayId, taskId]);
  React.useEffect(() => { void load(); }, [load]);

  const writeChecklist = async (itemId: string, checked: boolean, retry = false) => {
    if (!task || locks.current.has(itemId)) return;
    const previous = task.checklist.find((item) => item.id === itemId);
    if (!previous || previous.isChecked === checked) return;
    locks.current.add(itemId);
    setBusyItems((prev) => ({ ...prev, [itemId]: true }));
    setFailedItems((prev) => ({ ...prev, [itemId]: false }));
    setRetryItems((prev) => ({ ...prev, [itemId]: checked }));
    setTask((current) => current ? { ...current, checklist: current.checklist.map((item) => item.id === itemId ? { ...item, isChecked: checked, checkedAt: checked ? new Date().toISOString() : null } : item), checklistChecked: current.checklist.filter((item) => item.id === itemId ? checked : item.isChecked).length } : current);
    try {
      const result = await pathwayLearningApi.setTaskChecklistItemAndRead(pathwayId, taskId, itemId, checked);
      setTask((current) => current ? { ...current, checklist: current.checklist.map((item) => item.id === itemId ? { ...item, isChecked: checked, checkedAt: result.checkedAt } : item), checklistChecked: current.checklist.filter((item) => item.id === itemId ? checked : item.isChecked).length } : current);
    } catch {
      setTask((current) => current ? { ...current, checklist: current.checklist.map((item) => item.id === itemId ? previous : item), checklistChecked: current.checklist.filter((item) => item.id === itemId ? previous.isChecked : item.isChecked).length } : current);
      setFailedItems((prev) => ({ ...prev, [itemId]: true }));
      if (retry) setRetryItems((prev) => ({ ...prev, [itemId]: checked }));
    } finally {
      locks.current.delete(itemId);
      setBusyItems((prev) => ({ ...prev, [itemId]: false }));
    }
  };

  const markTaskDone = async () => {
    if (!task || !pathwayQuery.data || !progressQuery.data || savingTask) return;
    const previous = { isCompleted: task.isCompleted, completedAt: task.completedAt };
    const desired = !task.isCompleted;
    setSavingTask(true); setTaskFailed(false);
    setTask((current) => current ? { ...current, isCompleted: desired, completedAt: desired ? new Date().toISOString() : null } : current);
    try {
      const wrote = await updateProgressItem(pathwayId, pathwayQuery.data, "task", taskId, desired, undefined, { completed: previous.isCompleted, completedAt: previous.completedAt });
      if (!wrote) setTask((current) => current ? { ...current, ...previous } : current);
    } catch {
      setTask((current) => current ? { ...current, ...previous } : current);
      setTaskFailed(true);
    } finally { setSavingTask(false); }
  };

  const resourceStepId = task?.stepId ?? "";
  const metadataStep = pathwayQuery.data?.stages.flatMap((stage) => stage.steps).find((step) => step.id === resourceStepId);
  const stage = pathwayQuery.data?.stages.find((item) => item.steps.some((step) => step.id === resourceStepId));
  const goResource = (resourceId: string) => navigation.navigate("ResourceDetail", { pathwayId, resourceId, stepId: resourceStepId, stageTitle: stage?.title ?? stageTitle, stepTitle: metadataStep?.title ?? stepTitle, careerTitle: careerTitle ?? pathwayQuery.data?.career.title });

  return <DashboardScreenFrame activeTab="Pathway" onSelectTab={(tab) => navigateToDashboardTab(navigation, tab)}>
    <View style={styles.screen}>
      <View style={styles.topRow}><Pressable accessibilityRole="button" accessibilityLabel="Go back to practicals" onPress={() => navigation.goBack()} style={styles.back}><Text style={styles.backText}>‹  Back</Text></Pressable><View style={styles.progressPill}><Text style={styles.pillText}>{pathwayQuery.data?.progress?.percentage ?? 0}%</Text><Text style={styles.pillText}>{pathwayQuery.data?.progress?.completed ?? 0} of {pathwayQuery.data?.progress?.total ?? 0} steps</Text></View></View>
      {status === "loading" ? <View style={styles.center} testID="task-brief-loading"><ActivityIndicator color={colors.primary} /><Text style={styles.body}>Loading task brief…</Text></View> : status === "error" ? <ErrorState title="Task brief unavailable" message={failedLoad} onRetry={() => void load()} /> : task ? <ScrollView contentContainerStyle={styles.content} testID="practice-task-brief">
        <Text style={styles.breadcrumb}>{stageTitle} · Step {stepOrder} · {stepTitle}</Text>
        <Text style={styles.title}>{task.title}</Text>
        <View style={styles.tags}><Text style={styles.tag}>Task</Text>{task.estimatedWeeks !== null ? <Text style={styles.tag}>{task.estimatedWeeks} {task.estimatedWeeks === 1 ? "week" : "weeks"}</Text> : null}</View>
        <View style={styles.card}><Text style={styles.sectionTitle}>Goal</Text><Text style={styles.paragraph}>{task.goal}</Text></View>
        <View style={styles.card}><Text style={styles.sectionTitle}>What to make</Text>{task.whatToMake.length ? task.whatToMake.map((item, index) => <Text key={`${index}-${item}`} style={styles.paragraph}>{index + 1}.  {item}</Text>) : <Text style={styles.body}>No deliverables are listed.</Text>}</View>
        <Accordion title="Hints" open={open.hints} onToggle={() => setOpen((prev) => ({ ...prev, hints: !prev.hints }))}>{task.hints.length ? task.hints.map((item, index) => <Text key={`${index}-${item}`} style={styles.paragraph}>{index + 1}.  {item}</Text>) : <Text style={styles.body}>No hints are listed.</Text>}</Accordion>
        <Accordion title="Helpful links" open={open.links} onToggle={() => setOpen((prev) => ({ ...prev, links: !prev.links }))}>{task.helpfulLinks.length ? task.helpfulLinks.map((item) => <View key={item.id} style={styles.linkRow}><View style={styles.tags}><Text style={styles.tag}>{item.type === "COURSE" ? "Course" : item.type}</Text><Text style={styles.tag}>{item.costStatus === "FREE" ? "Free" : item.costStatus === "PAID" ? "Paid" : "Price varies"}</Text></View><Text style={styles.body}>{item.title} · {item.provider}</Text><Pressable accessibilityRole="button" onPress={() => goResource(item.id)} style={styles.secondary}><Text style={styles.secondaryText}>View details</Text></Pressable></View>) : <Text style={styles.body}>No helpful links are listed.</Text>}</Accordion>
        <Accordion title="Check your own work" open={open.checklist} onToggle={() => setOpen((prev) => ({ ...prev, checklist: !prev.checklist }))}>
          {task.checklist.map((item) => <View key={item.id} style={styles.checkRow}>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={item.text} accessibilityState={{ checked: item.isChecked, disabled: Boolean(busyItems[item.id]), busy: Boolean(busyItems[item.id]) }} disabled={Boolean(busyItems[item.id])} onPress={() => void writeChecklist(item.id, !item.isChecked)} style={[styles.checkbox, item.isChecked && styles.checked]}><Text style={styles.checkMark}>{item.isChecked ? "✓" : ""}</Text></Pressable>
            <View style={styles.flex}><Text style={styles.checkText}>{item.text}</Text>{item.checkedAt ? <Text style={styles.muted}>Checked {formatCompletionDate(item.checkedAt)}</Text> : null}{failedItems[item.id] ? <Text accessibilityRole="alert" style={styles.error}>Not saved. Try again.</Text> : null}</View>
            {failedItems[item.id] ? <Pressable accessibilityRole="button" accessibilityLabel={`Retry ${item.text}`} onPress={() => void writeChecklist(item.id, Boolean(retryItems[item.id]), true)} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable> : null}
          </View>)}
          <Text style={styles.disclaimer}>We do not collect or mark your work. You decide when it is done.</Text>
          {taskFailed ? <Text accessibilityRole="alert" style={styles.error}>Could not save your change. Please try again.</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: savingTask || !pathwayQuery.data || !progressQuery.data, busy: savingTask }} disabled={savingTask || !pathwayQuery.data || !progressQuery.data} onPress={() => void markTaskDone()} style={[styles.primary, task.isCompleted && styles.doneButton]}><Text style={styles.primaryText}>{savingTask ? "Saving…" : task.isCompleted ? "Undo task completion" : "Mark task as done"}</Text></Pressable>
          {task.isCompleted ? <Text style={styles.muted}>Marked complete by you on {formatCompletionDate(task.completedAt) ?? "an earlier date"}</Text> : null}
          <Pressable accessibilityRole="link" onPress={() => navigation.navigate("Feedback", { initialDescription: `Practical problem report\nPractical: ${task.title}\nPathway: ${careerTitle ?? pathwayQuery.data?.career.title ?? ""}\n\nPlease describe the problem:` })}><Text style={styles.report}>Report a problem with this practical</Text></Pressable>
        </Accordion>
      </ScrollView> : null}
    </View>
  </DashboardScreenFrame>;
}

function Accordion({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return <View style={styles.card}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={styles.accordion}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.breadcrumb}>{open ? "Hide" : "Show"}</Text></Pressable>{open ? <View style={styles.accordionBody}>{children}</View> : null}</View>;
}

const styles = StyleSheet.create({ screen: { flex: 1 }, topRow: { minHeight: 58, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, back: { minHeight: 44, justifyContent: "center", paddingRight: spacing.md }, backText: { ...typography.bodyMedium, color: colors.text }, progressPill: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.md }, pillText: { ...typography.caption, color: colors.text }, content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }, center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md }, breadcrumb: { ...typography.bodyMedium, color: colors.primary }, title: { ...typography.title, color: colors.text }, tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }, tag: { ...typography.caption, color: colors.primaryDark, backgroundColor: colors.primarySoft, borderRadius: radius.sm, overflow: "hidden", paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }, card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md }, sectionTitle: { ...typography.sectionTitle, color: colors.text }, paragraph: { ...typography.body, color: colors.text, backgroundColor: colors.background, padding: spacing.md, borderRadius: radius.md }, body: { ...typography.body, color: colors.textSecondary }, muted: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs }, accordion: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, accordionBody: { gap: spacing.md }, linkRow: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.background, gap: spacing.sm }, checkRow: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: spacing.md }, checkbox: { width: 36, height: 36, borderWidth: 2, borderColor: colors.textTertiary, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" }, checked: { backgroundColor: colors.primary, borderColor: colors.primary }, checkMark: { color: colors.surface, fontSize: 22 }, flex: { flex: 1 }, checkText: { ...typography.body, color: colors.text }, disclaimer: { ...typography.caption, color: colors.textSecondary, backgroundColor: colors.background, padding: spacing.md, borderRadius: radius.md }, primary: { minHeight: 50, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md }, doneButton: { backgroundColor: colors.textSecondary }, primaryText: { ...typography.bodyMedium, color: colors.surface }, secondary: { minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md }, secondaryText: { ...typography.bodyMedium, color: colors.text }, report: { ...typography.bodyMedium, color: colors.primary, textDecorationLine: "underline", marginTop: spacing.sm }, error: { ...typography.caption, color: colors.danger }, retry: { minHeight: 44, paddingHorizontal: spacing.sm, justifyContent: "center" }, retryText: { ...typography.bodyMedium, color: colors.primary } });
