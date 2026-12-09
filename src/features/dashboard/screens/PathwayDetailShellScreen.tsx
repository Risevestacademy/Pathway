import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { ErrorState } from "@shared/components/ErrorState";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { DashboardScreenFrame } from "../components/DashboardScreenFrame";
import { navigateToDashboardTab } from "../navigation";
import { usePathwayDetails, usePathwayProgress } from "../hooks/useDashboardQueries";
import { PathwayOverviewTab } from "./PathwayOverviewTab";
import { PathwayProgressTab } from "./PathwayProgressTab";
import { PathwayResourcesTab } from "./PathwayResourcesTab";
import { PracticeTasksTab } from "./PracticeTasksTab";

type Props = NativeStackScreenProps<RootStackParamList, "PathwayDetail">;
type DetailTab = "Overview" | "Resources" | "Practicals" | "Progress";
const TABS: DetailTab[] = ["Overview", "Resources", "Practicals", "Progress"];

export function PathwayDetailShellScreen({ navigation, route }: Props) {
  const [selectedTab, setSelectedTab] = React.useState<DetailTab>("Overview");
  const query = usePathwayDetails(route.params.pathwayId);
  const progressQuery = usePathwayProgress(route.params.pathwayId);
  const pathway = query.data;
  const total = progressQuery.data?.progress.total ?? pathway?.progress?.total ?? pathway?.career.stepCount ?? 0;
  const completed = progressQuery.data?.progress.completed ?? pathway?.progress?.completed ?? 0;
  const percent = progressQuery.data?.progress.percentage ?? pathway?.progress?.percentage ?? 0;

  return (
    <DashboardScreenFrame
      activeTab="Pathway"
      onSelectTab={(tab) => navigateToDashboardTab(navigation, tab)}
    >
      <View style={styles.screen}>
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("PathwayTab"))}
            style={styles.backButton}
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
            <Text style={styles.backText}>Back</Text>
          </Pressable>
          {query.status === "success" && pathway ? (
            <View style={styles.progressPill} accessibilityLabel={`${Math.round(percent)} percent, ${completed} of ${total} steps`}>
              <Text style={styles.progressText}>{Math.round(percent)}%</Text>
              <Text style={styles.progressDetail}>{completed} of {total} steps</Text>
            </View>
          ) : null}
        </View>

        {query.status === "loading" && !pathway ? (
          <View style={styles.loading} testID="pathway-detail-loading">
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.placeholderText}>Loading pathway…</Text>
          </View>
        ) : query.status === "error" && !pathway ? (
          <ErrorState
            title="We couldn't load this pathway"
            message={query.errorMessage ?? "Please try again."}
            onRetry={() => void query.retry()}
          />
        ) : (
          <>
            <View style={styles.careerHeader}>
              <View style={styles.careerIcon}><Ionicons name="briefcase-outline" size={25} color={colors.primary} /></View>
              <View style={styles.careerCopy}>
                <Text style={styles.eyebrow}>ROADMAP</Text>
                <Text style={styles.careerTitle}>{pathway?.career.title ?? route.params.careerTitle ?? "Pathway"}</Text>
              </View>
            </View>
            <View style={styles.tabBar} accessibilityRole="tablist">
              {TABS.map((tab) => (
                <Pressable
                  key={tab}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === selectedTab }}
                  onPress={() => setSelectedTab(tab)}
                  style={[styles.tab, selectedTab === tab && styles.tabSelected]}
                >
                  <Text style={[styles.tabText, selectedTab === tab && styles.tabTextSelected]}>{tab}</Text>
                </Pressable>
              ))}
            </View>
            {selectedTab === "Overview" && pathway ? (
              <PathwayOverviewTab
                pathway={pathway}
                progressQuery={progressQuery}
                onOpenStep={(stepId) => navigation.navigate("LearningStep", { stepId })}
                onShowProgress={() => setSelectedTab("Progress")}
              />
            ) : selectedTab === "Progress" && pathway ? (
              <PathwayProgressTab
                pathway={pathway}
                pathwayId={route.params.pathwayId}
                query={progressQuery}
                onOpenStep={(stepId) => navigation.navigate("LearningStep", { stepId })}
                onSwitchPathway={(pathwayId, careerTitle) => {
                  navigation.setParams({ pathwayId, careerTitle });
                  setSelectedTab("Overview");
                }}
              />
            ) : selectedTab === "Resources" && pathway ? (
              <PathwayResourcesTab
                pathway={pathway}
                pathwayId={route.params.pathwayId}
                careerTitle={pathway.career.title}
                query={progressQuery}
                navigation={navigation}
                onShowQuiz={(stageId, stageTitle) => {
                  const stage = pathway.stages.find((item) => item.id === stageId);
                  navigation.navigate("StageQuiz", {
                    pathwayId: route.params.pathwayId,
                    stageId,
                    stageTitle: stage?.title ?? stageTitle,
                    careerTitle: pathway.career.title,
                  });
                }}
              />
            ) : selectedTab === "Practicals" && pathway ? (
              <PracticeTasksTab
                pathwayId={route.params.pathwayId}
                careerTitle={pathway.career.title}
                pathway={pathway}
                query={progressQuery}
                navigation={navigation}
              />
            ) : (
              <View style={styles.placeholder}>
                <Text style={styles.placeholderTitle}>{selectedTab}</Text>
                <Text style={styles.placeholderText}>This section is coming soon.</Text>
              </View>
            )}
          </>
        )}
      </View>
    </DashboardScreenFrame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topRow: { minHeight: 58, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  backButton: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.sm, paddingRight: spacing.md },
  backText: { ...typography.bodyMedium, color: colors.text },
  progressPill: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.primarySoft, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  progressText: { ...typography.label, color: colors.primaryDark },
  progressDetail: { ...typography.caption, color: colors.primaryDark },
  careerHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  careerIcon: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.primarySoft },
  careerCopy: { flex: 1 },
  eyebrow: { ...typography.caption, color: colors.primaryDark, letterSpacing: 0.8 },
  careerTitle: { ...typography.title, color: colors.text, marginTop: spacing.xs },
  tabBar: { flexDirection: "row", alignItems: "stretch", paddingHorizontal: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  tab: { flex: 1, minWidth: 0, minHeight: 56, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.xs, paddingVertical: spacing.sm, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabSelected: { borderBottomColor: colors.primary },
  tabText: { ...typography.bodyMedium, color: colors.textSecondary, textAlign: "center", flexShrink: 1 },
  tabTextSelected: { color: colors.primary, fontWeight: "700" },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  placeholderTitle: { ...typography.sectionTitle, color: colors.text, marginBottom: spacing.sm },
  placeholderText: { ...typography.body, color: colors.textSecondary },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
});
