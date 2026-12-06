import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { useAuth } from "@features/auth/context/AuthContext";
import { Card } from "@shared/components/Card";
import { EmptyState } from "@shared/components/EmptyState";
import { ErrorState } from "@shared/components/ErrorState";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { DashboardScreenFrame } from "../components/DashboardScreenFrame";
import { useActivePathway, useSavedPathways } from "../hooks/useDashboardQueries";
import { navigateToDashboardTab } from "../navigation";
import { activatePathway } from "../api/dashboardMutations";
import { ApiRequestError } from "@shared/api/client";

type Props = Pick<NativeStackScreenProps<RootStackParamList, "PathwayTab">, "navigation">;

export function RoadmapLandingScreen({ navigation }: Props) {
  const { state } = useAuth();
  const userId = state.status === "authenticated" ? state.user.id : "anonymous";
  const saved = useSavedPathways(userId);
  const activeQuery = useActivePathway(userId);
  const [openMenuCareerId, setOpenMenuCareerId] = React.useState<string | null>(null);
  const [activatingCareerId, setActivatingCareerId] = React.useState<string | null>(null);
  const [activationError, setActivationError] = React.useState<string | null>(null);
  const active = activeQuery.activePathway;
  const currentStep = active?.progress?.nextStepId
    ? active.steps.find((step) => step.id === active.progress?.nextStepId)
    : active?.steps.find((step) => step.status !== "COMPLETED");

  const makeActive = async (careerId: string) => {
    setActivatingCareerId(careerId);
    setActivationError(null);
    try {
      await activatePathway(userId, careerId);
      setOpenMenuCareerId(null);
    } catch (error) {
      setActivationError(error instanceof ApiRequestError && error.status === 409
        ? "This career does not have a pathway yet."
        : "We couldn't activate this pathway. Please try again.");
    } finally {
      setActivatingCareerId(null);
    }
  };

  return (
    <DashboardScreenFrame
      activeTab="Pathway"
      onSelectTab={(tab) => navigateToDashboardTab(navigation, tab)}
    >
      <View style={styles.screen}>
        <View style={styles.segmented} accessibilityRole="tablist">
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: true }} style={[styles.segment, styles.segmentSelected]}>
            <Text style={[styles.segmentText, styles.segmentTextSelected]}>Roadmap</Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: false }}
            onPress={() => navigation.navigate("PathwayTab", { tab: "skillCheck" })}
            style={styles.segment}
          >
            <Text style={styles.segmentText}>Skill Check</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.title}>Your roadmaps</Text>
          {(saved.status === "loading" || activeQuery.status === "loading") && !saved.data ? (
            <View style={styles.status} testID="roadmap-loading">
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.body}>Loading your roadmaps…</Text>
            </View>
          ) : saved.status === "error" && !saved.data ? (
            <ErrorState
              title="We couldn't load your roadmaps"
              message={saved.errorMessage ?? "Please try again."}
              onRetry={() => void saved.retry()}
            />
          ) : saved.status === "success" && saved.pathways.length === 0 ? (
            <EmptyState
              icon="map-outline"
              title="No pathways yet"
              message="Explore careers to find a roadmap that fits your goals."
            />
          ) : (
            <View style={styles.list}>
              {saved.pathways.map((pathway) => {
                const isActive = pathway.isActive;
                const pathwayId = isActive && active?.career?.id === pathway.career.id
                  ? active.pathway?.id
                  : undefined;
                return (
                  <Card key={pathway.career.id}>
                    <View style={styles.cardHead}>
                      <View style={styles.iconCircle}>
                        <Ionicons name="briefcase-outline" size={22} color={colors.primary} />
                      </View>
                      <View style={styles.heading}>
                        <Text style={styles.careerTitle}>{pathway.career.title}</Text>
                        {isActive ? <Text style={styles.badge}>ACTIVE</Text> : null}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Actions for ${pathway.career.title}`}
                          accessibilityState={{ expanded: openMenuCareerId === pathway.career.id }}
                          onPress={() => setOpenMenuCareerId(openMenuCareerId === pathway.career.id ? null : pathway.career.id)}
                          style={styles.menuButton}
                        >
                          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
                        </Pressable>
                      </View>
                    </View>
                    {openMenuCareerId === pathway.career.id ? (
                      <View style={styles.menu}>
                        {isActive && pathwayId ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => navigation.navigate("PathwayDetail", { pathwayId, careerTitle: pathway.career.title })}
                          >
                            <Text style={styles.menuAction}>Open roadmap</Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            accessibilityRole="button"
                            disabled={activatingCareerId !== null}
                            onPress={() => void makeActive(pathway.career.id)}
                          >
                            <Text style={styles.menuAction}>{activatingCareerId === pathway.career.id ? "Making active…" : "Make active"}</Text>
                          </Pressable>
                        )}
                      </View>
                    ) : null}
                    {isActive && currentStep ? (
                      <Text style={styles.currentAt}>Currently at · {currentStep.title}</Text>
                    ) : null}
                    <Text style={styles.progressText}>
                      {pathway.progress.completed} of {pathway.progress.total} steps · {Math.round(Math.max(0, Math.min(100, pathway.progress.percentage)))}%
                    </Text>
                    {isActive && pathwayId ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Continue ${pathway.career.title} roadmap`}
                        onPress={() => navigation.navigate("PathwayDetail", { pathwayId, careerTitle: pathway.career.title })}
                        style={styles.continueButton}
                      >
                        <Text style={styles.continueText}>Continue roadmap</Text>
                        <Ionicons name="arrow-forward" size={18} color={colors.surface} />
                      </Pressable>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          )}
          {activeQuery.status === "error" && saved.data ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>
              Current-step details are unavailable. Roadmap progress may be out of date.
            </Text>
          ) : null}
          {activationError ? <Text accessibilityRole="alert" style={styles.inlineError}>{activationError}</Text> : null}
        </ScrollView>
      </View>
    </DashboardScreenFrame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  segmented: { flexDirection: "row", marginHorizontal: spacing.lg, marginTop: spacing.md, padding: 3, borderRadius: radius.pill, backgroundColor: colors.background },
  segment: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: spacing.sm, borderRadius: radius.pill },
  segmentSelected: { backgroundColor: colors.primary },
  segmentText: { ...typography.bodyMedium, color: colors.textSecondary },
  segmentTextSelected: { color: colors.surface },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  title: { ...typography.title, color: colors.text },
  status: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  body: { ...typography.body, color: colors.textSecondary },
  list: { gap: spacing.md },
  cardHead: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  iconCircle: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  heading: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  careerTitle: { ...typography.sectionTitle, color: colors.text, flex: 1 },
  badge: { ...typography.caption, color: colors.primaryDark, backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  menuButton: { padding: spacing.xs },
  menu: { alignSelf: "flex-end", backgroundColor: colors.background, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, marginTop: spacing.sm },
  menuAction: { ...typography.bodyMedium, color: colors.primaryDark },
  currentAt: { ...typography.body, color: colors.textSecondary, marginTop: spacing.md },
  progressText: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.sm },
  continueButton: { marginTop: spacing.md, backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  continueText: { ...typography.bodyMedium, color: colors.surface },
  inlineError: { ...typography.caption, color: colors.danger },
});
