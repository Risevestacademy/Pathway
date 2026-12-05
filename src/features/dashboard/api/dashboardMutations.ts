import { dashboardApi } from "./dashboardApi";
import { pathwayLearningApi } from "./pathwayLearningApi";
import {
  refreshDashboardQueries,
  updateDashboardActivePathwayCache,
  updateDashboardStepCache,
  updateDashboardStartingPointCache,
} from "../hooks/useDashboardQueries";
import type { StepProgressStatus } from "../types";

export async function activatePathway(userId: string, careerId: string): Promise<void> {
  const activePathway = await dashboardApi.setActivePathway(careerId);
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
