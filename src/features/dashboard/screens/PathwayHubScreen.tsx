import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { useAuth } from "@features/auth/context/AuthContext";
import { ApiRequestError } from "@shared/api/client";
import { Card } from "@shared/components/Card";
import { EmptyState } from "@shared/components/EmptyState";
import { ErrorState } from "@shared/components/ErrorState";
import { PrimaryButton } from "@shared/components/PrimaryButton";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { SkillsAssessmentContent } from "../components/SkillsAssessmentContent";
import { DashboardScreenFrame } from "../components/DashboardScreenFrame";
import { dashboardApi } from "../api/dashboardApi";
import { pathwayLearningApi } from "../api/pathwayLearningApi";
import { useActivePathway } from "../hooks/useDashboardQueries";
import type {
  PathwayMetadataDto,
  PathwayStageResourceDto,
  PathwayStageTaskDto,
  PathwayTasksDto,
  PathwayResourcesDto,
  PathwayTaskDetailDto,
} from "../types";
import { navigateToDashboardTab } from "../navigation";

type Props = Pick<NativeStackScreenProps<RootStackParamList, "PathwayTab">, "navigation">;
type PathwaySection = "My Pathway" | "Skill Check";
type PathwayContentTab = "Resources" | "Practice Tasks" | "Completed";

const SECTION_TABS: PathwaySection[] = ["My Pathway", "Skill Check"];
const CONTENT_TABS: PathwayContentTab[] = ["Resources", "Practice Tasks", "Completed"];

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "Your session has expired. Please sign in again.";
    if (error.kind === "network") {
      return "Unable to connect. Check your internet connection and try again.";
    }
  }
  return "We couldn't load this pathway. Check your connection and try again.";
}

function getMutationError(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "Your session has expired. Please sign in again.";
    if (error.status === 409) return "Save this career to your pathways before updating progress.";
    if (error.kind === "network") {
      return "Unable to connect. Check your internet connection and try again.";
    }
  }
  return "We couldn't update your progress. Please try again.";
}

export function PathwayHubScreen({ navigation }: Props) {
  const { state } = useAuth();
  const userId = state.status === "authenticated" ? state.user.id : "anonymous";
  const activeQuery = useActivePathway(userId);
  const [section, setSection] = useState<PathwaySection>("My Pathway");
  const [pathway, setPathway] = useState<PathwayMetadataDto | null>(null);
  const [pathwayStatus, setPathwayStatus] = useState<"loading" | "success" | "error">("loading");
  const [pathwayError, setPathwayError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const pathwayId = activeQuery.activePathway?.pathway?.id ?? null;

  useEffect(() => {
    if (!pathwayId) return;
    let isCurrent = true;
    dashboardApi
      .getPathwayDetails(pathwayId)
      .then((result) => {
        if (isCurrent) {
          setPathway(result);
          setPathwayStatus("success");
        }
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setPathwayError(getErrorMessage(error));
          setPathwayStatus("error");
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [pathwayId, refreshVersion]);

  const retryActivePathway = activeQuery.retry;
  const refreshPathway = useCallback(() => {
    setPathwayStatus("loading");
    setRefreshVersion((value) => value + 1);
    void retryActivePathway();
  }, [retryActivePathway]);

  return (
    <DashboardScreenFrame
      activeTab="Pathway"
      onSelectTab={(tab) => navigateToDashboardTab(navigation, tab)}
    >
      <View style={styles.screen}>
        <SectionTabs selected={section} onSelect={setSection} />
        {activeQuery.status === "loading" && !activeQuery.data ? (
          <LoadingState message="Loading your pathway…" />
        ) : activeQuery.status === "error" && !activeQuery.data ? (
          <ErrorState
            title={"We couldn't load your active pathway"}
            message={activeQuery.errorMessage ?? "Please try again."}
            onRetry={() => void activeQuery.retry()}
          />
        ) : !pathwayId || !activeQuery.activePathway?.career ? (
          <View style={styles.emptyPathway}>
            <EmptyState
              icon="map-outline"
              title="Your pathway starts here"
              message="Choose a career pathway to find lessons, practice tasks, and skill checks."
            />
            <PrimaryButton
              title="Explore careers"
              onPress={() => navigation.navigate("Catalogue", { showFiltered: true })}
            />
          </View>
        ) : pathwayStatus === "error" ? (
          <ErrorState
            title={"We couldn't load your pathway"}
            message={pathwayError ?? "Please try again."}
            onRetry={refreshPathway}
          />
        ) : pathwayStatus === "loading" || !pathway || pathway.id !== pathwayId ? (
          <LoadingState message="Loading pathway lessons…" />
        ) : section === "My Pathway" ? (
          <MyPathwayContent
            key={pathwayId}
            pathway={pathway}
            pathwayId={pathwayId}
            onRefresh={refreshPathway}
          />
        ) : (
          <SkillCheckContent key={pathwayId} navigation={navigation} />
        )}
      </View>
    </DashboardScreenFrame>
  );
}

function SectionTabs({
  selected,
  onSelect,
}: {
  selected: PathwaySection;
  onSelect: (tab: PathwaySection) => void;
}) {
  return (
    <View style={styles.sectionTabs} accessibilityRole="tablist">
      {SECTION_TABS.map((tab) => (
        <Pressable
          key={tab}
          accessibilityRole="tab"
          accessibilityState={{ selected: selected === tab }}
          onPress={() => onSelect(tab)}
          style={[styles.sectionTab, selected === tab && styles.sectionTabSelected]}
        >
          <Text style={[styles.sectionTabText, selected === tab && styles.sectionTabTextSelected]}>
            {tab}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function MyPathwayContent({
  pathway,
  pathwayId,
  onRefresh,
}: {
  pathway: PathwayMetadataDto;
  pathwayId: string;
  onRefresh: () => void;
}) {
  const [contentTab, setContentTab] = useState<PathwayContentTab>("Resources");
  const [resources, setResources] = useState<PathwayResourcesDto | null>(null);
  const [tasks, setTasks] = useState<PathwayTasksDto | null>(null);
  const [contentStatus, setContentStatus] = useState<"loading" | "success" | "error">("loading");
  const [contentError, setContentError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [expandedStageId, setExpandedStageId] = useState<string | null | undefined>(undefined);
  const [taskDetail, setTaskDetail] = useState<PathwayTaskDetailDto | null>(null);
  const [loadingTaskId, setLoadingTaskId] = useState<string | null>(null);

  const fetchContent = useCallback(
    () =>
      Promise.all([
        pathwayLearningApi.getResources(pathwayId),
        pathwayLearningApi.getTasks(pathwayId),
      ]),
    [pathwayId],
  );

  const applyContent = useCallback(
    (resourceResponse: PathwayResourcesDto, taskResponse: PathwayTasksDto) => {
      setResources(resourceResponse);
      setTasks(taskResponse);
      setContentStatus("success");
      setContentError(null);
    },
    [],
  );

  const loadContent = useCallback(async () => {
    try {
      const [resourceResponse, taskResponse] = await fetchContent();
      applyContent(resourceResponse, taskResponse);
    } catch (error) {
      setContentError(getErrorMessage(error));
      setContentStatus("error");
    }
  }, [applyContent, fetchContent]);

  useEffect(() => {
    let isCurrent = true;
    fetchContent()
      .then(([resourceResponse, taskResponse]) => {
        if (isCurrent) applyContent(resourceResponse, taskResponse);
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setContentError(getErrorMessage(error));
          setContentStatus("error");
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [applyContent, fetchContent, reloadVersion]);

  const reload = () => {
    setContentStatus("loading");
    setReloadVersion((version) => version + 1);
  };

  const updateCompletion = async (id: string, update: () => Promise<void>) => {
    setUpdatingId(id);
    setActionError(null);
    try {
      await update();
      await loadContent();
      onRefresh();
    } catch (error) {
      setActionError(getMutationError(error));
    } finally {
      setUpdatingId(null);
    }
  };

  const openResource = async (resourceId: string, stepId: string) => {
    setUpdatingId(resourceId);
    setActionError(null);
    try {
      const resource = await pathwayLearningApi.getResource(pathwayId, resourceId, stepId);
      await Linking.openURL(resource.url);
    } catch {
      setActionError("This learning resource couldn't be opened. Please try again.");
    } finally {
      setUpdatingId(null);
    }
  };

  const openTaskDetails = async (task: PathwayStageTaskDto) => {
    if (taskDetail?.id === task.id) {
      setTaskDetail(null);
      return;
    }
    setLoadingTaskId(task.id);
    setActionError(null);
    try {
      setTaskDetail(await pathwayLearningApi.getTask(pathwayId, task.id));
    } catch {
      setActionError("This practice task couldn't be loaded. Please try again.");
    } finally {
      setLoadingTaskId(null);
    }
  };

  const toggleChecklistItem = async (taskId: string, itemId: string, checked: boolean) => {
    setUpdatingId(itemId);
    setActionError(null);
    try {
      await pathwayLearningApi.setTaskChecklistItem(pathwayId, taskId, itemId, !checked);
      await loadContent();
      setTaskDetail(await pathwayLearningApi.getTask(pathwayId, taskId));
    } catch (error) {
      setActionError(getMutationError(error));
    } finally {
      setUpdatingId(null);
    }
  };

  const getResourcesForStage = (stageId: string) =>
    resources?.stages.find((item) => item.id === stageId);
  const getTasksForStage = (stageId: string) => tasks?.stages.find((item) => item.id === stageId);
  const progress = pathway.progress;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      testID="my-pathway-content"
    >
      <View style={styles.careerHeading}>
        <View style={styles.careerIcon}>
          <Ionicons name="briefcase-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.careerTitle}>{pathway.career.title}</Text>
          <Text style={styles.careerMeta}>
            {progress
              ? `${progress.completed} of ${progress.total} steps · ${Math.round(
                  Math.max(0, Math.min(100, progress.percentage)),
                )}% complete`
              : `${pathway.career.stepCount} steps`}
          </Text>
        </View>
      </View>

      {progress ? (
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.max(0, Math.min(100, progress.percentage))}%` },
            ]}
          />
        </View>
      ) : null}

      <View style={styles.contentTabs} accessibilityRole="tablist">
        {CONTENT_TABS.map((tab) => (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: contentTab === tab }}
            onPress={() => setContentTab(tab)}
            style={[styles.contentTab, contentTab === tab && styles.contentTabSelected]}
          >
            <Text
              style={[styles.contentTabText, contentTab === tab && styles.contentTabTextSelected]}
            >
              {tab}
            </Text>
          </Pressable>
        ))}
      </View>

      {contentStatus === "loading" ? (
        <LoadingState message="Loading pathway activities…" />
      ) : contentStatus === "error" ? (
        <ErrorState
          title={"We couldn't load pathway activities"}
          message={contentError ?? "Please try again."}
          onRetry={reload}
        />
      ) : pathway.stages.length === 0 ? (
        <EmptyState
          icon="book-outline"
          title="No lessons yet"
          message="Learning activities will appear here when they're available."
        />
      ) : (
        pathway.stages.map((stage) => {
          const nextStepId = pathway.progress?.nextStepId;
          const defaultStage = nextStepId
            ? pathway.stages.find((item) => item.steps.some((step) => step.id === nextStepId))
            : pathway.stages[0];
          const selectedStageId =
            expandedStageId === undefined ? defaultStage?.id : expandedStageId;
          const expanded = selectedStageId === stage.id;
          const resourceStage = getResourcesForStage(stage.id);
          const taskStage = getTasksForStage(stage.id);
          return (
            <Card key={stage.id} style={styles.stageCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setExpandedStageId(expanded ? null : stage.id)}
                style={styles.stageHeader}
                testID={`pathway-stage-${stage.id}`}
              >
                <View style={styles.flex}>
                  <Text style={styles.stageTitle}>{stage.title}</Text>
                  <Text style={styles.stageMeta}>
                    {stage.progress
                      ? `${stage.progress.completed} of ${stage.progress.total} steps · ${Math.round(
                          Math.max(0, Math.min(100, stage.progress.percentage)),
                        )}%`
                      : "Progress unavailable"}
                  </Text>
                </View>
                <Ionicons
                  name={expanded ? "chevron-up" : "chevron-down"}
                  size={18}
                  color={colors.primary}
                />
              </Pressable>
              {expanded ? (
                <View style={styles.stageBody}>
                  {stage.steps.map((step) => {
                    const resourceStep = resourceStage?.steps.find((item) => item.id === step.id);
                    const taskStep = taskStage?.steps.find((item) => item.id === step.id);
                    const stepCompleted =
                      step.status === "COMPLETED" || resourceStep?.status === "COMPLETED";
                    const visibleResources = resourceStep?.resources ?? [];
                    const visibleTasks = taskStep?.tasks ?? [];
                    const completedResources = visibleResources.filter(
                      (resource) => resource.isCompleted,
                    );
                    const completedTasks = visibleTasks.filter((task) => task.isCompleted);
                    const completedStepItems = completedResources.length + completedTasks.length;

                    if (contentTab === "Completed" && !stepCompleted && completedStepItems === 0) {
                      return null;
                    }
                    if (
                      contentTab === "Resources" &&
                      visibleResources.length === 0 &&
                      stepCompleted
                    ) {
                      return null;
                    }
                    if (
                      contentTab === "Practice Tasks" &&
                      visibleTasks.length === 0 &&
                      stepCompleted
                    ) {
                      return null;
                    }

                    return (
                      <View key={step.id} style={styles.stepSection}>
                        <View style={styles.stepHeader}>
                          <View style={styles.flex}>
                            <Text style={styles.stepTitle}>{step.title}</Text>
                            {contentTab !== "Completed" ? (
                              <Text style={styles.stepSummary}>
                                {step.skills.join(" · ") || step.expectedActivity}
                              </Text>
                            ) : null}
                          </View>
                          {stepCompleted ? (
                            <Ionicons name="checkmark-circle" size={19} color={colors.success} />
                          ) : null}
                        </View>
                        {contentTab === "Resources" ? (
                          visibleResources.map((resource) => (
                            <ResourceCard
                              key={resource.id}
                              resource={resource}
                              updating={updatingId === resource.id}
                              onOpen={() => void openResource(resource.id, step.id)}
                              onToggleComplete={() =>
                                void updateCompletion(resource.id, () =>
                                  pathwayLearningApi.setResourceCompletion(
                                    pathwayId,
                                    resource.id,
                                    !resource.isCompleted,
                                  ),
                                )
                              }
                            />
                          ))
                        ) : contentTab === "Practice Tasks" ? (
                          visibleTasks.map((task) => (
                            <View key={task.id} style={styles.taskGroup}>
                              <TaskCard
                                task={task}
                                updating={updatingId === task.id}
                                openingDetails={loadingTaskId === task.id}
                                detailsOpen={taskDetail?.id === task.id}
                                onOpenDetails={() => void openTaskDetails(task)}
                                onToggleComplete={() =>
                                  void updateCompletion(task.id, () =>
                                    pathwayLearningApi.setTaskCompletion(
                                      pathwayId,
                                      task.id,
                                      !task.isCompleted,
                                    ),
                                  )
                                }
                              />
                              {taskDetail?.id === task.id ? (
                                <TaskDetails
                                  detail={taskDetail}
                                  updatingId={updatingId}
                                  onToggleChecklistItem={toggleChecklistItem}
                                  onOpenLink={(url) =>
                                    void Linking.openURL(url).catch(() =>
                                      setActionError("This helpful link couldn't be opened."),
                                    )
                                  }
                                />
                              ) : null}
                            </View>
                          ))
                        ) : (
                          <>
                            {stepCompleted ? (
                              <CompletedRow label="Lesson" title={step.title} />
                            ) : null}
                            {completedResources.map((resource) => (
                              <CompletedRow
                                key={resource.id}
                                label={resource.type}
                                title={resource.title}
                              />
                            ))}
                            {completedTasks.map((task) => (
                              <CompletedRow
                                key={task.id}
                                label="Practice task"
                                title={task.title}
                              />
                            ))}
                          </>
                        )}
                        {contentTab !== "Completed" ? (
                          <Pressable
                            accessibilityRole="button"
                            disabled={updatingId === step.id}
                            onPress={() =>
                              void updateCompletion(step.id, () =>
                                pathwayLearningApi.setStepCompletion(
                                  pathwayId,
                                  step.id,
                                  !stepCompleted,
                                ),
                              )
                            }
                            style={styles.stepCompletion}
                          >
                            <Ionicons
                              name={stepCompleted ? "checkmark-circle" : "ellipse-outline"}
                              size={17}
                              color={stepCompleted ? colors.success : colors.primary}
                            />
                            <Text style={styles.stepCompletionText}>
                              {stepCompleted ? "Completed" : "Mark lesson complete"}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </Card>
          );
        })
      )}
      {actionError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {actionError}
        </Text>
      ) : null}
    </ScrollView>
  );
}

function ResourceCard({
  resource,
  updating,
  onOpen,
  onToggleComplete,
}: {
  resource: PathwayStageResourceDto;
  updating: boolean;
  onOpen: () => void;
  onToggleComplete: () => void;
}) {
  return (
    <View style={styles.activityCard}>
      <View style={styles.badges}>
        <View style={[styles.badge, styles.resourceBadge]}>
          <Text style={[styles.badgeText, styles.resourceBadgeText]}>{resource.type}</Text>
        </View>
        {resource.estimatedWeeks !== null ? (
          <View style={[styles.badge, styles.timeBadge]}>
            <Text style={[styles.badgeText, styles.timeBadgeText]}>
              {resource.estimatedWeeks} {resource.estimatedWeeks === 1 ? "Week" : "Weeks"}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.activityTitle}>{resource.title}</Text>
      <Text style={styles.activityMeta}>{resource.provider}</Text>
      <View style={styles.activityActions}>
        <Pressable
          accessibilityRole="button"
          disabled={updating}
          onPress={onOpen}
          style={styles.openButton}
        >
          <Text style={styles.openButtonText}>{updating ? "Opening…" : "Open"}</Text>
          <Ionicons name="arrow-forward" size={15} color={colors.surface} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={updating}
          onPress={onToggleComplete}
          style={styles.completeButton}
        >
          <Ionicons
            name={resource.isCompleted ? "checkmark-circle" : "ellipse-outline"}
            size={18}
            color={resource.isCompleted ? colors.success : colors.textSecondary}
          />
          <Text style={styles.completeButtonText}>
            {resource.isCompleted ? "Completed" : "Mark complete"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function TaskCard({
  task,
  updating,
  openingDetails,
  detailsOpen,
  onOpenDetails,
  onToggleComplete,
}: {
  task: PathwayStageTaskDto;
  updating: boolean;
  openingDetails: boolean;
  detailsOpen: boolean;
  onOpenDetails: () => void;
  onToggleComplete: () => void;
}) {
  return (
    <View style={styles.activityCard}>
      <View style={styles.badges}>
        <View style={[styles.badge, styles.taskBadge]}>
          <Text style={[styles.badgeText, styles.taskBadgeText]}>Practice task</Text>
        </View>
        {task.estimatedWeeks !== null ? (
          <View style={[styles.badge, styles.timeBadge]}>
            <Text style={[styles.badgeText, styles.timeBadgeText]}>
              {task.estimatedWeeks} {task.estimatedWeeks === 1 ? "Week" : "Weeks"}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.activityTitle}>{task.title}</Text>
      <Text style={styles.activityMeta}>{task.goal}</Text>
      <Text style={styles.checklistProgress}>
        {task.checklistChecked} of {task.checklistTotal} checklist items complete
      </Text>
      <Pressable
        accessibilityRole="button"
        disabled={openingDetails}
        onPress={onOpenDetails}
        style={styles.taskDetailsButton}
      >
        <Text style={styles.backLinkText}>
          {openingDetails ? "Loading task…" : detailsOpen ? "Hide task details" : "Task details"}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={updating}
        onPress={onToggleComplete}
        style={styles.taskCompletion}
      >
        <Ionicons
          name={task.isCompleted ? "checkmark-circle" : "ellipse-outline"}
          size={18}
          color={task.isCompleted ? colors.success : colors.primary}
        />
        <Text style={styles.completeButtonText}>
          {task.isCompleted ? "Completed" : "Mark task complete"}
        </Text>
      </Pressable>
    </View>
  );
}

function TaskDetails({
  detail,
  updatingId,
  onToggleChecklistItem,
  onOpenLink,
}: {
  detail: PathwayTaskDetailDto;
  updatingId: string | null;
  onToggleChecklistItem: (taskId: string, itemId: string, checked: boolean) => void;
  onOpenLink: (url: string) => void;
}) {
  return (
    <View style={styles.taskDetails}>
      {detail.whatToMake.length > 0 ? (
        <View style={styles.taskDetailsSection}>
          <Text style={styles.taskDetailsTitle}>What to make</Text>
          {detail.whatToMake.map((item) => (
            <Text key={item} style={styles.activityMeta}>
              • {item}
            </Text>
          ))}
        </View>
      ) : null}
      {detail.hints.length > 0 ? (
        <View style={styles.taskDetailsSection}>
          <Text style={styles.taskDetailsTitle}>Hints</Text>
          {detail.hints.map((hint) => (
            <Text key={hint} style={styles.activityMeta}>
              • {hint}
            </Text>
          ))}
        </View>
      ) : null}
      {detail.checklist.length > 0 ? (
        <View style={styles.taskDetailsSection}>
          <Text style={styles.taskDetailsTitle}>Checklist</Text>
          {detail.checklist.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.isChecked }}
              disabled={updatingId === item.id}
              onPress={() => onToggleChecklistItem(detail.id, item.id, item.isChecked)}
              style={styles.checklistItem}
            >
              <Ionicons
                name={item.isChecked ? "checkbox" : "square-outline"}
                size={18}
                color={item.isChecked ? colors.success : colors.textSecondary}
              />
              <Text style={styles.activityMeta}>{item.text}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {detail.helpfulLinks.length > 0 ? (
        <View style={styles.taskDetailsSection}>
          <Text style={styles.taskDetailsTitle}>Helpful links</Text>
          {detail.helpfulLinks.map((link) => (
            <Pressable
              key={link.id}
              accessibilityRole="link"
              onPress={() => onOpenLink(link.url)}
              style={styles.helpfulLink}
            >
              <Text style={styles.backLinkText}>{link.title}</Text>
              <Text style={styles.activityMeta}>{link.provider}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function CompletedRow({ label, title }: { label: string; title: string }) {
  return (
    <View style={styles.completedRow}>
      <Ionicons name="checkmark-circle" size={18} color={colors.success} />
      <View style={styles.flex}>
        <Text style={styles.activityTitle}>{title}</Text>
        <Text style={styles.activityMeta}>{label}</Text>
      </View>
    </View>
  );
}

function SkillCheckContent({ navigation }: Pick<Props, "navigation">) {
  return (
    <SkillsAssessmentContent
      onOpenStep={(stepId) => navigation.navigate("LearningStep", { stepId })}
    />
  );
}

function LoadingState({ message }: { message: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.primary} />
      <Text style={styles.careerMeta}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  emptyPathway: { flex: 1, justifyContent: "center", paddingHorizontal: spacing.lg },
  sectionTabs: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  sectionTab: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
  sectionTabSelected: { backgroundColor: "#F0E4FF" },
  sectionTabText: { ...typography.caption, color: colors.textSecondary },
  sectionTabTextSelected: { color: colors.primary, fontWeight: "700" },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  careerHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  careerIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FCE4EF",
  },
  flex: { flex: 1 },
  careerTitle: { ...typography.sectionTitle, color: colors.text },
  careerMeta: { ...typography.caption, color: colors.textSecondary },
  progressTrack: {
    height: 5,
    overflow: "hidden",
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  progressFill: { height: "100%", backgroundColor: colors.primary },
  contentTabs: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  contentTab: {
    minHeight: 32,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  contentTabSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  contentTabText: { ...typography.caption, color: colors.textSecondary, fontSize: 12 },
  contentTabTextSelected: { color: colors.surface },
  stageCard: { padding: spacing.md },
  stageHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  stageTitle: { ...typography.bodyMedium, color: colors.text },
  stageMeta: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  stageBody: { marginTop: spacing.sm },
  stepSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  stepHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  stepTitle: { ...typography.bodyMedium, color: colors.text },
  stepSummary: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  activityCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  taskGroup: { gap: spacing.sm },
  badges: { flexDirection: "row", gap: spacing.xs, flexWrap: "wrap" },
  badge: { borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  badgeText: { ...typography.caption, fontSize: 11 },
  resourceBadge: { backgroundColor: "#FDE8E7" },
  resourceBadgeText: { color: "#C74740" },
  timeBadge: { backgroundColor: "#F0E4FF" },
  timeBadgeText: { color: colors.primary },
  taskBadge: { backgroundColor: "#E5F4FF" },
  taskBadgeText: { color: "#2376AD" },
  activityTitle: { ...typography.bodyMedium, color: colors.text },
  activityMeta: { ...typography.caption, color: colors.textSecondary },
  activityActions: { gap: spacing.sm, marginTop: spacing.xs },
  openButton: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: "#9860F4",
    paddingHorizontal: spacing.md,
  },
  openButtonText: { ...typography.caption, color: colors.surface, fontWeight: "700" },
  completeButton: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  completeButtonText: { ...typography.caption, color: colors.textSecondary },
  checklistProgress: { ...typography.caption, color: colors.textTertiary },
  taskCompletion: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  taskDetailsButton: { alignSelf: "flex-start", paddingVertical: spacing.xs },
  taskDetails: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  taskDetailsSection: { gap: spacing.xs },
  taskDetailsTitle: { ...typography.caption, color: colors.text, fontWeight: "700" },
  checklistItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  helpfulLink: { gap: 2, paddingVertical: spacing.xs },
  stepCompletion: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  stepCompletionText: { ...typography.caption, color: colors.primary },
  completedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: "#F2FAF4",
    padding: spacing.sm,
  },
  error: { ...typography.caption, color: colors.danger },
  loading: { minHeight: 160, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  pageTitle: { ...typography.title, color: colors.text },
  pageSubtitle: { ...typography.body, color: colors.textSecondary },
  quizStageCard: { padding: spacing.md, gap: spacing.md },
  quizStageHeading: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  quizActions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
  secondaryButton: {
    minHeight: 36,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: { ...typography.caption, color: colors.textSecondary },
  backLink: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start" },
  backLinkText: { ...typography.bodyMedium, color: colors.primary },
  resultCard: { padding: spacing.lg, alignItems: "center", gap: spacing.xs },
  resultLabel: { ...typography.sectionTitle, color: colors.text },
  resultScore: { ...typography.title, color: colors.primary },
  resultMeta: { ...typography.caption, color: colors.textSecondary },
  answerReview: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    gap: spacing.xs,
  },
  questionCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  questionNumber: { ...typography.caption, color: colors.primary, letterSpacing: 0.6 },
  questionPrompt: { ...typography.bodyMedium, color: colors.text },
  answerText: { ...typography.caption, color: colors.textSecondary },
  answerCorrect: { color: colors.success },
  answerIncorrect: { color: colors.danger },
  option: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  optionSelected: { backgroundColor: "#F0E4FF" },
  optionText: { ...typography.body, color: colors.text, flex: 1 },
  errorContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.lg,
    gap: spacing.md,
  },
});
