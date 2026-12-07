import React from "react";
import { ActivityIndicator, Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { ErrorState } from "@shared/components/ErrorState";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { DashboardScreenFrame } from "../components/DashboardScreenFrame";
import { navigateToDashboardTab } from "../navigation";
import { usePathwayDetails, usePathwayProgress, usePathwayResources } from "../hooks/useDashboardQueries";
import { pathwayLearningApi } from "../api/pathwayLearningApi";
import { updateProgressItem } from "../api/dashboardMutations";
import type { PathwayResourceDetailDto } from "../types";
import { formatCompletionDate } from "../utils/formatCompletionDate";

type Props = NativeStackScreenProps<RootStackParamList, "ResourceDetail">;
type CompletionSheet = { resourceTitle: string; taskDone: boolean; complete: number; total: number; nextStepId: string | null; nextTitle: string | null };

export function isSafeResourceUrl(value: string): boolean {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

export function ResourceDetailScreen({ navigation, route }: Props) {
  const { pathwayId, resourceId, stepId, stageTitle, stepTitle, careerTitle } = route.params;
  const progressQuery = usePathwayProgress(pathwayId);
  const resourcesQuery = usePathwayResources(pathwayId);
  const pathwayQuery = usePathwayDetails(pathwayId);
  const [resource, setResource] = React.useState<PathwayResourceDetailDto | null>(null);
  const [status, setStatus] = React.useState<"loading" | "success" | "error">("loading");
  const [error, setError] = React.useState("We couldn't load this resource. Please try again.");
  const [afterOpen, setAfterOpen] = React.useState(false);
  const [usageOpen, setUsageOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [completionSheet, setCompletionSheet] = React.useState<CompletionSheet | null>(null);

  const load = React.useCallback(async () => {
    setStatus("loading");
    try {
      const result = await pathwayLearningApi.getResource(pathwayId, resourceId, stepId);
      setResource(result);
      setStatus("success");
    } catch {
      setError("We couldn't load this resource. It may have been withdrawn or is no longer available.");
      setStatus("error");
    }
  }, [pathwayId, resourceId, stepId]);

  React.useEffect(() => { void load(); }, [load]);

  const checked = resourcesQuery.data?.stages.flatMap((stage) => stage.steps.flatMap((step) => step.resources)).find((item) => item.id === resourceId)?.isCompleted ?? resource?.isCompleted ?? false;
  const markDone = async () => {
    if (!resource || saving || !pathwayQuery.data || !resourcesQuery.data) return;
    setSaving(true);
    try {
      const desired = !checked;
      const wrote = await updateProgressItem(pathwayId, pathwayQuery.data, "resource", resourceId, desired);
      if (!wrote) return;
      setResource((previous) => previous ? { ...previous, isCompleted: desired, completedAt: desired ? new Date().toISOString() : null } : previous);
      const stepResources = resourcesQuery.data?.stages.flatMap((stage) => stage.steps).find((step) => step.id === stepId)?.resources ?? [];
      const completesStep = desired && stepResources.length > 0 && stepResources.every((item) => item.id === resourceId || item.isCompleted);
      if (completesStep) {
        try {
          await updateProgressItem(pathwayId, pathwayQuery.data, "step", stepId, true);
          const pathwaySteps = pathwayQuery.data.stages.flatMap((stage) => stage.steps).sort((a, b) => a.order - b.order);
          const stepIndex = pathwaySteps.findIndex((step) => step.id === stepId);
          const next = stepIndex >= 0 ? pathwaySteps[stepIndex + 1] : undefined;
          setCompletionSheet({ resourceTitle: resource.title, taskDone: false, complete: Math.min((progressQuery.data?.progress.completed ?? 0) + 1, progressQuery.data?.progress.total ?? 0), total: progressQuery.data?.progress.total ?? 0, nextStepId: next?.id ?? null, nextTitle: next?.title ?? null });
        } catch {
          await updateProgressItem(pathwayId, pathwayQuery.data, "resource", resourceId, false).catch(() => undefined);
          setResource((previous) => previous ? { ...previous, isCompleted: false, completedAt: null } : previous);
          throw new Error("Step completion failed");
        }
      }
    } catch {
      Alert.alert("Could not save your change", "Please try again.");
    } finally { setSaving(false); }
  };

  const openArticle = async () => {
    if (!resource || !isSafeResourceUrl(resource.url)) {
      Alert.alert("Link unavailable", "This resource does not have a safe HTTPS link.");
      return;
    }
    try { await Linking.openURL(resource.url); }
    catch { Alert.alert("Couldn't open the article", "Try again or visit the provider's website."); }
  };

  const openTask = () => {
    if (!resource?.nextTask) return;
    const step = pathwayQuery.data?.stages.flatMap((entry) => entry.steps).find((entry) => entry.id === stepId);
    navigation.navigate("PracticeTaskDetail", { pathwayId, taskId: resource.nextTask.id, stageTitle, stepTitle, stepOrder: step?.order ?? 1, careerTitle });
  };

  return <DashboardScreenFrame activeTab="Pathway" onSelectTab={(tab) => navigateToDashboardTab(navigation, tab)}>
    <View style={styles.screen}>
      <View style={styles.topRow}><Pressable accessibilityRole="button" accessibilityLabel="Go back to resources" onPress={() => navigation.goBack()} style={styles.back}><Text style={styles.backText}>‹  Back</Text></Pressable><View style={styles.progressPill}><Text style={styles.pillText}>{pathwayQuery.data?.progress?.percentage ?? 0}%</Text><Text style={styles.pillText}>{pathwayQuery.data?.progress?.completed ?? 0} of {pathwayQuery.data?.progress?.total ?? 0} steps</Text></View></View>
      {status === "loading" ? <View style={styles.center} testID="resource-detail-loading"><ActivityIndicator color={colors.primary} /><Text style={styles.body}>Loading resource…</Text></View> : status === "error" ? <ErrorState title="Resource unavailable" message={error} onRetry={() => void load()} /> : resource ? <ScrollView contentContainerStyle={styles.content} testID="resource-detail-screen">
        <Text style={styles.breadcrumb}>{stageTitle} · {stepTitle}</Text>
        <Text style={styles.title}>{resource.title}</Text><Text style={styles.provider}>by {resource.provider}</Text>
        <View style={styles.card}>
          <View style={styles.tags}><Text style={styles.tag}>{resource.type === "ARTICLE" ? "Article" : resource.type}</Text>{typeof resource.estimatedWeeks === "number" ? <Text style={styles.tag}>{resource.estimatedWeeks} {resource.estimatedWeeks === 1 ? "week" : "weeks"}</Text> : null}<Text style={[styles.tag, resource.costStatus === "FREE" ? styles.freeTag : styles.paidTag]}>{resource.costStatus === "FREE" ? "Free" : resource.costStatus === "PAID" ? "Paid" : "Price varies"}</Text></View>
          <Pressable accessibilityRole="button" onPress={() => void openArticle()} style={styles.primary}><Text style={styles.primaryText}>Open article</Text></Pressable>
          <Text style={styles.body}>Opens on the provider’s site. Opening it does not mark it done.</Text>
          {resource.lastCheckedDate && formatCompletionDate(resource.lastCheckedDate) ? <Text style={styles.body}>Last checked {formatCompletionDate(resource.lastCheckedDate)}</Text> : null}
          <View style={styles.divider} />
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled: saving || !pathwayQuery.data || !progressQuery.data || !resourcesQuery.data, busy: saving }} accessibilityLabel="I have done this resource" disabled={saving || !pathwayQuery.data || !progressQuery.data || !resourcesQuery.data} onPress={() => void markDone()} style={styles.checkRow}><View style={[styles.checkbox, checked && styles.checked]}><Text style={styles.checkMark}>{checked ? "✓" : ""}</Text></View><View style={styles.flex}><Text style={styles.checkTitle}>I have done this resource</Text><Text style={styles.body}>Your own tick. Only you see it.</Text></View></Pressable>
          <Pressable accessibilityRole="link" onPress={() => navigation.navigate("Feedback", { initialDescription: `Resource problem report\nResource: ${resource.title}\nProvider: ${resource.provider}\nPathway: ${careerTitle ?? pathwayQuery.data?.career.title ?? ""}\n\nPlease describe the problem:` })}><Text style={styles.report}>Report a problem with this resource</Text></Pressable>
        </View>
        <View style={styles.card}><Text style={styles.sectionTitle}>What it covers</Text><Text style={styles.paragraph}>{resource.description ?? "No description is available for this resource."}</Text></View>
        <Accordion title="After this you can" open={afterOpen} onToggle={() => setAfterOpen(!afterOpen)}>{resource.outcomes.length ? resource.outcomes.map((item, index) => <Text key={`${index}-${item}`} style={styles.paragraph}>{index + 1}  {item}</Text>) : <Text style={styles.body}>No outcomes are listed.</Text>}</Accordion>
        <Accordion title="How to use it" open={usageOpen} onToggle={() => setUsageOpen(!usageOpen)}>{resource.usageNote ? <Text style={styles.paragraph}>{resource.usageNote}</Text> : <Text style={styles.body}>No usage note is available.</Text>}</Accordion>
        {resource.nextTask ? <View style={styles.nextCard}><Text style={styles.breadcrumb}>Next in this step</Text><Text style={styles.sectionTitle}>Practice task: {resource.nextTask.title}</Text><Text style={styles.paragraph}>{resource.nextTask.goal}</Text><Pressable accessibilityRole="button" onPress={openTask} style={styles.secondary}><Text style={styles.secondaryText}>View brief</Text></Pressable></View> : null}
      </ScrollView> : null}
    </View>
    <Modal visible={Boolean(completionSheet)} animationType="slide" transparent onRequestClose={() => setCompletionSheet(null)}><View style={styles.modalBackdrop}><View style={styles.completionModal}><Text style={styles.sectionTitle}>Step complete</Text><Text style={styles.body}>{stepTitle}. You marked this step complete.</Text><View style={styles.paragraph}><Text style={styles.body}>✓  Resource: {completionSheet?.resourceTitle}</Text><Text style={styles.body}>{completionSheet?.taskDone ? "✓  Practice task complete" : "○  Practice task: not ticked. You can still do it later."}</Text></View><Text style={styles.sectionTitle}>{completionSheet?.complete} of {completionSheet?.total} steps complete</Text><Pressable accessibilityRole="button" onPress={() => setCompletionSheet(null)} style={styles.secondary}><Text style={styles.secondaryText}>Stay here</Text></Pressable>{completionSheet?.nextTitle ? <Pressable accessibilityRole="button" onPress={() => { const id = completionSheet.nextStepId; setCompletionSheet(null); if (id) navigation.navigate("LearningStep", { stepId: id }); }} style={styles.primary}><Text style={styles.primaryText}>Next Step: {completionSheet.nextTitle}</Text></Pressable> : null}<Text style={styles.body}>Progress is self-reported. You can undo this any time.</Text></View></View></Modal>
  </DashboardScreenFrame>;
}

function Accordion({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return <View style={styles.card}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={styles.accordion}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.breadcrumb}>{open ? "Hide" : "Show"}</Text></Pressable>{open ? <View style={styles.accordionBody}>{children}</View> : null}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, topRow: { minHeight: 58, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, back: { minHeight: 44, justifyContent: "center", paddingRight: spacing.md }, backText: { ...typography.bodyMedium, color: colors.text }, progressPill: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.md }, pillText: { ...typography.caption, color: colors.text }, content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }, center: { flex: 1, justifyContent: "center", alignItems: "center", gap: spacing.md }, breadcrumb: { ...typography.bodyMedium, color: colors.primary }, title: { ...typography.title, color: colors.text }, provider: { ...typography.body, color: colors.textSecondary }, card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md }, tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }, tag: { ...typography.caption, color: colors.primaryDark, backgroundColor: colors.primarySoft, borderRadius: radius.sm, overflow: "hidden", paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }, freeTag: { backgroundColor: "#D1FAE5", color: "#047857" }, paidTag: { backgroundColor: "#FEF3C7", color: "#92400E" }, primary: { minHeight: 52, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }, primaryText: { ...typography.bodyMedium, color: colors.surface }, body: { ...typography.body, color: colors.textSecondary }, divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.xs }, checkRow: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: spacing.md }, checkbox: { width: 36, height: 36, borderWidth: 2, borderColor: colors.textTertiary, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" }, checked: { backgroundColor: colors.primary, borderColor: colors.primary }, checkMark: { color: colors.surface, fontSize: 22 }, flex: { flex: 1 }, checkTitle: { ...typography.bodyMedium, color: colors.text }, report: { ...typography.bodyMedium, color: colors.primary, textDecorationLine: "underline", marginTop: spacing.sm }, sectionTitle: { ...typography.sectionTitle, color: colors.text }, paragraph: { ...typography.body, color: colors.text, backgroundColor: colors.background, padding: spacing.md, borderRadius: radius.md }, accordion: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, accordionBody: { gap: spacing.sm }, nextCard: { borderRadius: radius.lg, backgroundColor: colors.primarySoft, padding: spacing.md, gap: spacing.md }, secondary: { minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.md }, secondaryText: { ...typography.bodyMedium, color: colors.text }, error: { ...typography.caption, color: colors.danger }, modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" }, modal: { maxHeight: "80%", backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, gap: spacing.md }, completionModal: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxxl }, label: { ...typography.bodyMedium, color: colors.text },
});

