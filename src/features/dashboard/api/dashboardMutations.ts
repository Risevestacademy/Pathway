import { dashboardApi } from "./dashboardApi";
import { pathwayLearningApi } from "./pathwayLearningApi";
import {
  getPathwayProgressSnapshot,
  refreshPathwayProgress,
  refreshDashboardQueries,
  updatePathwayProgressSnapshot,
  updateDashboardActivePathwayCache,
  updateDashboardStepCache,
  updateDashboardStartingPointCache,
} from "../hooks/useDashboardQueries";
import { recordUserActivity } from "../store/activityStore";
import { recordDashboardGoalAction } from "../store/xpStore";
import type { StepProgressStatus } from "../types";
import type { PathwayMetadataDto, PathwayProgressScreenDataDto } from "../types";

export type ProgressItemKind = "step" | "resource" | "task";

const progressWriteLocks = new Set<string>();

function completionKey(pathwayId: string, kind: ProgressItemKind, itemId: string) {
  return `${pathwayId}:${kind}:${itemId}`;
}

function setProgressItem(
  data: PathwayProgressScreenDataDto,
  metadata: PathwayMetadataDto,
  kind: ProgressItemKind,
  itemId: string,
  completed: boolean,
  completedAt: string | null,
): PathwayProgressScreenDataDto {
  if (kind === "step") {
    const stage = metadata.stages.find((candidate) => candidate.steps.some((step) => step.id === itemId));
    const step = stage?.steps.find((candidate) => candidate.id === itemId);
    if (!stage || !step) return data;
    const old = data.progress.completedSteps.find((candidate) => candidate.id === itemId);
    const wasCompleted = Boolean(old);
    if (completed === wasCompleted) return data;
    const delta = completed ? 1 : -1;
    const completedSteps = completed
      ? [{ id: itemId, title: step.title, order: step.order, stage: { id: stage.id, title: stage.title, order: stage.order }, completedAt }, ...data.progress.completedSteps]
      : data.progress.completedSteps.filter((candidate) => candidate.id !== itemId);
    completedSteps.sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
    const allSteps = metadata.stages.flatMap((entry) => entry.steps.map((item) => ({ item, stage: entry }))).sort((a, b) => a.item.order - b.item.order);
    const completedIds = new Set(completedSteps.map((entry) => entry.id));
    const next = allSteps.find(({ item }) => !completedIds.has(item.id));
    const total = data.progress.progress.total;
    const nextCompleted = Math.max(0, Math.min(total, data.progress.progress.completed + delta));
    return {
      ...data,
      progress: {
        ...data.progress,
        progress: { ...data.progress.progress, completed: nextCompleted, percentage: total > 0 ? Math.round((nextCompleted / total) * 100) : 0 },
        completedSteps,
        nextStep: next ? { id: next.item.id, title: next.item.title, order: next.item.order, stage: { id: next.stage.id, title: next.stage.title, order: next.stage.order } } : null,
        stages: data.progress.stages.map((entry) => entry.id !== stage.id ? entry : {
          ...entry,
          progress: {
            ...entry.progress,
            completed: Math.max(0, Math.min(entry.progress.total, entry.progress.completed + delta)),
            percentage: entry.progress.total > 0 ? Math.round((Math.max(0, Math.min(entry.progress.total, entry.progress.completed + delta)) / entry.progress.total) * 100) : 0,
          },
        }),
      },
    };
  }

  const update = <T extends { id: string; isCompleted: boolean; completedAt: string | null }>(items: T[]) =>
    items.map((item) => item.id === itemId ? { ...item, isCompleted: completed, completedAt: completed ? completedAt : null } : item);
  if (kind === "resource") {
    return {
      ...data,
      resources: {
        ...data.resources,
        stages: data.resources.stages.map((stage) => ({
          ...stage,
          steps: stage.steps.map((step) => ({ ...step, resources: update(step.resources) })),
        })),
        optionalPaidCourses: update(data.resources.optionalPaidCourses),
      },
    };
  }
  return {
    ...data,
    tasks: {
      ...data.tasks,
      stages: data.tasks.stages.map((stage) => ({
        ...stage,
        steps: stage.steps.map((step) => ({ ...step, tasks: update(step.tasks) })),
      })),
    },
  };
}

export async function updateProgressItem(
  pathwayId: string,
  metadata: PathwayMetadataDto,
  kind: ProgressItemKind,
  itemId: string,
  completed: boolean,
  now: () => Date = () => new Date(),
  knownState?: { completed: boolean; completedAt: string | null },
): Promise<boolean> {
  const key = completionKey(pathwayId, kind, itemId);
  if (progressWriteLocks.has(key)) return false;
  const snapshot = getPathwayProgressSnapshot(pathwayId);
  if (!snapshot) throw new Error("Pathway progress is not loaded.");
  let wasCompleted = knownState?.completed ?? false;
  let previousCompletedAt: string | null = knownState?.completedAt ?? null;
  if (kind === "step") {
    const item = snapshot.progress.completedSteps.find((candidate) => candidate.id === itemId);
    if (!knownState) { wasCompleted = Boolean(item); previousCompletedAt = item?.completedAt ?? null; }
  } else if (kind === "resource") {
    const item = snapshot.resources.stages.flatMap((stage) => stage.steps.flatMap((step) => step.resources)).concat(snapshot.resources.optionalPaidCourses).find((candidate) => candidate.id === itemId);
    if (!knownState) { wasCompleted = item?.isCompleted ?? false; previousCompletedAt = item?.completedAt ?? null; }
  } else {
    const item = snapshot.tasks.stages.flatMap((stage) => stage.steps.flatMap((step) => step.tasks)).find((candidate) => candidate.id === itemId);
    if (!knownState) { wasCompleted = item?.isCompleted ?? false; previousCompletedAt = item?.completedAt ?? null; }
  }
  if (wasCompleted === completed) return false;

  progressWriteLocks.add(key);
  updatePathwayProgressSnapshot(pathwayId, (current) => setProgressItem(current, metadata, kind, itemId, completed, completed ? now().toISOString() : null));
  try {
    let completedAt: string | null = null;
    if (kind === "step") {
      const response = await pathwayLearningApi.setStepCompletionAndRead(pathwayId, itemId, completed);
      completedAt = response.completedAt;
      updatePathwayProgressSnapshot(pathwayId, (current) => {
        const adjusted = setProgressItem(current, metadata, kind, itemId, completed, completedAt);
        return {
          ...adjusted,
          progress: {
            ...adjusted.progress,
            progress: {
              completed: response.progress.completed,
              total: response.progress.total,
              percentage: response.progress.percentage,
              selfReported: response.progress.selfReported,
            },
            nextStep: response.nextStepId
              ? adjusted.progress.stages.flatMap((stage) => metadata.stages.find((m) => m.id === stage.id)?.steps.map((step) => ({ step, stage })) ?? []).find(({ step }) => step.id === response.nextStepId)
                ? (() => { const next = metadata.stages.flatMap((stage) => stage.steps.map((step) => ({ step, stage }))).find(({ step }) => step.id === response.nextStepId); return next ? { id: next.step.id, title: next.step.title, order: next.step.order, stage: { id: next.stage.id, title: next.stage.title, order: next.stage.order } } : null; })()
                : null
              : null,
            stages: adjusted.progress.stages.map((stage) => stage.id === response.stageProgress?.stageId && response.stageProgress
              ? { ...stage, progress: { completed: response.stageProgress.completed, total: response.stageProgress.total, percentage: response.stageProgress.percentage } }
              : stage),
          },
        };
      });
    } else if (kind === "resource") {
      const response = await pathwayLearningApi.setResourceCompletionAndRead(pathwayId, itemId, completed);
      completedAt = response.completedAt;
    } else {
      const response = await pathwayLearningApi.setTaskCompletionAndRead(pathwayId, itemId, completed);
      completedAt = response.completedAt;
    }
    if (kind !== "step") {
      updatePathwayProgressSnapshot(pathwayId, (current) => setProgressItem(current, metadata, kind, itemId, completed, completedAt));
    }
    void refreshPathwayProgress(pathwayId, kind);
    return true;
  } catch (error) {
    updatePathwayProgressSnapshot(pathwayId, (current) => setProgressItem(current, metadata, kind, itemId, wasCompleted, previousCompletedAt));
    throw error;
  } finally {
    progressWriteLocks.delete(key);
  }
}

export async function activatePathway(userId: string, careerId: string): Promise<void> {
  const activePathway = await dashboardApi.setActivePathway(careerId);
  try {
    await recordDashboardGoalAction(userId, "start-pathway", careerId, new Date().toISOString());
  } catch (error) {
    console.error("Could not save pathway-start goal progress.", error);
  }
  try {
    await recordUserActivity(userId, careerId, "pathway-start", new Date().toISOString());
  } catch (error) {
    console.error("Could not save pathway-start activity.", error);
  }
  updateDashboardActivePathwayCache(userId, activePathway);
  await refreshDashboardQueries(userId);
}

export async function updatePathwayStepStatus(
  userId: string,
  pathwayId: string,
  stepId: string,
  status: StepProgressStatus,
): Promise<void> {
  await pathwayLearningApi.setStepCompletion(pathwayId, stepId, status === "COMPLETED");
  if (status === "COMPLETED") {
    try {
      await recordDashboardGoalAction(
        userId,
        "complete-lesson",
        stepId,
        new Date().toISOString(),
      );
    } catch (error) {
      console.error("Could not save lesson-completion goal progress.", error);
    }
  }
  updateDashboardStepCache(userId, stepId, status);
  await refreshDashboardQueries(userId);
}

export async function updatePathwayStartingPoint(
  userId: string,
  careerId: string,
  stepId: string | null,
): Promise<void> {
  const updated = await dashboardApi.setStartingPoint(careerId, stepId);
  updateDashboardStartingPointCache(userId, updated.careerId, updated.progress);
  await refreshDashboardQueries(userId);
}
