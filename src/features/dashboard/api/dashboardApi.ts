import { ApiRequestError, apiRequest } from "@shared/api/client";
import type {
  ActivePathwayCareerDto,
  ActivePathwayProgressDto,
  ActivePathwayResponseDto,
  ActivePathwayStepDto,
  ActivePathwayStepStatus,
  ActivePathwaySummaryDto,
  PathwayMetadataDto,
  PathwayStageDto,
  PathwayStageProgressDto,
  PathwayStepResourceOverviewDto,
  PathwayStepTaskOverviewDto,
  PathwayStepDetailDto,
  SavedPathwayDto,
  StartingPointResponseDto,
} from "../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new ApiRequestError(0, "Invalid dashboard response", "invalid-response");
}

function parseCareer(value: unknown): ActivePathwayCareerDto | null {
  if (value === undefined || value === null) return null;
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.slug !== "string" ||
    typeof value.title !== "string" ||
    typeof value.roleSummary !== "string" ||
    typeof value.retired !== "boolean"
  ) {
    return invalidResponse();
  }
  return {
    id: value.id,
    slug: value.slug,
    title: value.title,
    roleSummary: value.roleSummary,
    retired: value.retired,
  };
}

function parsePathway(value: unknown): ActivePathwaySummaryDto | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.title !== "string") {
    return invalidResponse();
  }
  return { id: value.id, title: value.title };
}

function parseProgress(value: unknown): ActivePathwayProgressDto | null {
  if (value === undefined || value === null) return null;
  if (
    !isRecord(value) ||
    typeof value.completed !== "number" ||
    typeof value.total !== "number" ||
    typeof value.percentage !== "number" ||
    typeof value.selfReported !== "boolean" ||
    (value.startStepId !== null && typeof value.startStepId !== "string") ||
    (value.nextStepId !== undefined &&
      value.nextStepId !== null &&
      typeof value.nextStepId !== "string")
  ) {
    return invalidResponse();
  }
  return {
    completed: value.completed,
    total: value.total,
    percentage: value.percentage,
    ...(typeof value.nextStepId === "string" || value.nextStepId === null
      ? { nextStepId: value.nextStepId }
      : {}),
    selfReported: value.selfReported,
    startStepId: value.startStepId,
  };
}

function parseSteps(value: unknown): ActivePathwayStepDto[] {
  if (!Array.isArray(value)) return invalidResponse();
  return value.map((step): ActivePathwayStepDto => {
    if (
      !isRecord(step) ||
      typeof step.id !== "string" ||
      typeof step.order !== "number" ||
      typeof step.title !== "string" ||
      !Array.isArray(step.skills) ||
      !["NOT_STARTED", "IN_PROGRESS", "COMPLETED"].includes(String(step.status))
    ) {
      return invalidResponse();
    }

    const skills = step.skills.map((skill) => {
      if (!isRecord(skill) || typeof skill.id !== "string" || typeof skill.name !== "string") {
        return invalidResponse();
      }
      return { id: skill.id, name: skill.name };
    });

    return {
      id: step.id,
      order: step.order,
      title: step.title,
      skills,
      status: step.status as ActivePathwayStepStatus,
    };
  });
}

function parseActivePathway(value: unknown): ActivePathwayResponseDto {
  if (!isRecord(value)) return invalidResponse();
  const career = parseCareer(value.career);
  const pathway = parsePathway(value.pathway);
  const progress = parseProgress(value.progress);
  const steps = parseSteps(value.steps);

  if ((career === null) !== (pathway === null)) return invalidResponse();

  return { career, pathway, progress, steps };
}

function parseSavedPathways(value: unknown): SavedPathwayDto[] {
  if (!Array.isArray(value)) return invalidResponse();
  return value.map((item): SavedPathwayDto => {
    if (
      !isRecord(item) ||
      !isRecord(item.career) ||
      typeof item.career.id !== "string" ||
      typeof item.career.slug !== "string" ||
      typeof item.career.title !== "string" ||
      typeof item.career.retired !== "boolean" ||
      typeof item.isActive !== "boolean" ||
      !isRecord(item.progress) ||
      typeof item.progress.completed !== "number" ||
      typeof item.progress.total !== "number" ||
      typeof item.progress.percentage !== "number"
    ) {
      return invalidResponse();
    }

    return {
      career: {
        id: item.career.id,
        slug: item.career.slug,
        title: item.career.title,
        retired: item.career.retired,
      },
      isActive: item.isActive,
      progress: {
        completed: item.progress.completed,
        total: item.progress.total,
        percentage: item.progress.percentage,
      },
    };
  });
}

function parsePathwayStageProgress(value: unknown): PathwayStageProgressDto | null {
  if (value === null) return null;
  if (
    !isRecord(value) ||
    typeof value.completed !== "number" ||
    typeof value.total !== "number" ||
    typeof value.percentage !== "number"
  ) {
    return invalidResponse();
  }
  return {
    completed: value.completed,
    total: value.total,
    percentage: value.percentage,
  };
}

function parseStageQuiz(value: unknown): { status: string } | null {
  if (value === null) return null;
  if (!isRecord(value) || typeof value.status !== "string") return invalidResponse();
  return { status: value.status };
}

function parsePathwayMetadata(value: unknown): PathwayMetadataDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !isRecord(value.career) ||
    typeof value.career.id !== "string" ||
    typeof value.career.title !== "string" ||
    (value.career.description !== null && typeof value.career.description !== "string") ||
    typeof value.career.retired !== "boolean" ||
    typeof value.career.stageCount !== "number" ||
    typeof value.career.stepCount !== "number" ||
    typeof value.career.resourceCount !== "number" ||
    !Array.isArray(value.stages)
  ) {
    return invalidResponse();
  }
  const stages = value.stages.map((stage): PathwayStageDto => {
    if (
      !isRecord(stage) ||
      typeof stage.id !== "string" ||
      typeof stage.title !== "string" ||
      typeof stage.order !== "number" ||
      (stage.description !== null && typeof stage.description !== "string") ||
      !Array.isArray(stage.steps)
    ) {
      return invalidResponse();
    }
    const progress = parsePathwayStageProgress(stage.progress);
    const quiz = parseStageQuiz(stage.quiz);
    const steps = stage.steps.map((step): PathwayStageDto["steps"][number] => {
      if (
        !isRecord(step) ||
        typeof step.id !== "string" ||
        typeof step.title !== "string" ||
        typeof step.order !== "number" ||
        (step.status !== null &&
          !["NOT_STARTED", "IN_PROGRESS", "COMPLETED"].includes(String(step.status))) ||
        (step.description !== null && typeof step.description !== "string") ||
        !Array.isArray(step.skills) ||
        !step.skills.every((skill) => typeof skill === "string") ||
        (step.expectedActivity !== null && typeof step.expectedActivity !== "string") ||
        (step.careerReadiness !== null && typeof step.careerReadiness !== "string") ||
        (step.resources !== undefined && !Array.isArray(step.resources)) ||
        (step.tasks !== undefined && !Array.isArray(step.tasks))
      ) {
        return invalidResponse();
      }
      return {
        id: step.id,
        title: step.title,
        order: step.order,
        status: step.status as ActivePathwayStepStatus | null,
        description: step.description,
        skills: step.skills as string[],
        expectedActivity: step.expectedActivity,
        careerReadiness: step.careerReadiness,
        resources: (step.resources ?? []).map(parseStepResourceOverview),
        tasks: (step.tasks ?? []).map(parseStepTaskOverview),
      };
    });
    return {
      id: stage.id,
      title: stage.title,
      order: stage.order,
      description: stage.description,
      progress,
      quiz,
      steps,
    };
  });
  let progress: PathwayMetadataDto["progress"] = null;
  if (value.progress !== null) {
    if (
      !isRecord(value.progress) ||
      typeof value.progress.completed !== "number" ||
      typeof value.progress.total !== "number" ||
      typeof value.progress.percentage !== "number" ||
      (value.progress.nextStepId !== null && typeof value.progress.nextStepId !== "string") ||
      typeof value.progress.selfReported !== "boolean"
    ) {
      return invalidResponse();
    }
    progress = {
      completed: value.progress.completed,
      total: value.progress.total,
      percentage: value.progress.percentage,
      nextStepId: value.progress.nextStepId,
      selfReported: value.progress.selfReported,
    };
  }
  return {
    id: value.id,
    career: {
      id: value.career.id,
      title: value.career.title,
      description: value.career.description,
      retired: value.career.retired,
      stageCount: value.career.stageCount,
      stepCount: value.career.stepCount,
      resourceCount: value.career.resourceCount,
    },
    progress,
    stages,
  };
}

function parseStepResourceOverview(value: unknown): PathwayStepResourceOverviewDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    (value.url !== null && typeof value.url !== "string") ||
    (value.type !== null && typeof value.type !== "string") ||
    (value.costStatus !== null && typeof value.costStatus !== "string") ||
    (value.estimatedWeeks !== null && typeof value.estimatedWeeks !== "number") ||
    (value.provider !== null && typeof value.provider !== "string")
  ) {
    return invalidResponse();
  }
  return {
    id: value.id,
    title: value.title,
    url: value.url,
    type: value.type,
    costStatus: value.costStatus,
    estimatedWeeks: value.estimatedWeeks,
    provider: value.provider,
  };
}

function parseStepTaskOverview(value: unknown): PathwayStepTaskOverviewDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.goal !== "string" ||
    (value.estimatedWeeks !== null && typeof value.estimatedWeeks !== "number") ||
    !Array.isArray(value.whatToMake) ||
    !value.whatToMake.every((item) => typeof item === "string") ||
    !Array.isArray(value.hints) ||
    !value.hints.every((item) => typeof item === "string") ||
    !Array.isArray(value.checklist) ||
    !value.checklist.every((item) => typeof item === "string")
  ) {
    return invalidResponse();
  }
  return {
    id: value.id,
    title: value.title,
    goal: value.goal,
    estimatedWeeks: value.estimatedWeeks,
    whatToMake: value.whatToMake,
    hints: value.hints,
    checklist: value.checklist,
  };
}

function parseSkills(value: unknown): { id: string; name: string }[] {
  if (!Array.isArray(value)) return invalidResponse();
  return value.map((skill) => {
    if (!isRecord(skill) || typeof skill.id !== "string" || typeof skill.name !== "string") {
      return invalidResponse();
    }
    return { id: skill.id, name: skill.name };
  });
}

function parsePathwayStep(value: unknown): PathwayStepDetailDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.pathwayId !== "string" ||
    typeof value.careerId !== "string" ||
    typeof value.title !== "string" ||
    (value.description !== null && typeof value.description !== "string") ||
    typeof value.learningObjective !== "string" ||
    (value.prerequisites !== null && typeof value.prerequisites !== "string") ||
    typeof value.expectedActivity !== "string" ||
    typeof value.order !== "number" ||
    !Array.isArray(value.resources)
  ) {
    return invalidResponse();
  }
  const resources = value.resources.map((resource) => {
    if (
      !isRecord(resource) ||
      typeof resource.id !== "string" ||
      typeof resource.title !== "string" ||
      (resource.description !== null && typeof resource.description !== "string") ||
      typeof resource.url !== "string" ||
      !["COURSE", "CERTIFICATION", "ARTICLE", "VIDEO", "BOOK"].includes(String(resource.type)) ||
      typeof resource.provider !== "string" ||
      !["FREE", "PAID", "UNKNOWN"].includes(String(resource.costStatus)) ||
      (resource.certificationCost !== null && typeof resource.certificationCost !== "string") ||
      typeof resource.curationRationale !== "string" ||
      typeof resource.lastCheckedDate !== "string"
    ) {
      return invalidResponse();
    }
    return {
      id: resource.id,
      title: resource.title,
      description: resource.description,
      url: resource.url,
      type: resource.type as PathwayStepDetailDto["resources"][number]["type"],
      provider: resource.provider,
      costStatus: resource.costStatus as PathwayStepDetailDto["resources"][number]["costStatus"],
      certificationCost: resource.certificationCost,
      curationRationale: resource.curationRationale,
      lastCheckedDate: resource.lastCheckedDate,
      skills: parseSkills(resource.skills),
    };
  });
  return {
    id: value.id,
    pathwayId: value.pathwayId,
    careerId: value.careerId,
    title: value.title,
    description: value.description,
    learningObjective: value.learningObjective,
    prerequisites: value.prerequisites,
    expectedActivity: value.expectedActivity,
    order: value.order,
    skills: parseSkills(value.skills),
    resources,
  };
}

function parseStartingPointResponse(value: unknown): StartingPointResponseDto {
  if (
    !isRecord(value) ||
    typeof value.careerId !== "string" ||
    (value.startStepId !== null && typeof value.startStepId !== "string")
  ) {
    return invalidResponse();
  }
  const progress = parseProgress(value.progress);
  if (!progress) return invalidResponse();
  return {
    careerId: value.careerId,
    startStepId: value.startStepId,
    progress,
  };
}

export class DashboardApi {
  async getActivePathway(): Promise<ActivePathwayResponseDto> {
    const response = await apiRequest<unknown>("/api/v1/me/active-pathway", {
      requiresAuth: true,
    });
    return parseActivePathway(response);
  }

  async getSavedPathways(): Promise<SavedPathwayDto[]> {
    const response = await apiRequest<unknown>("/api/v1/me/pathways", {
      requiresAuth: true,
    });
    return parseSavedPathways(response);
  }

  async setActivePathway(careerId: string): Promise<ActivePathwayResponseDto> {
    const response = await apiRequest<unknown>("/api/v1/me/active-pathway", {
      method: "PUT",
      requiresAuth: true,
      body: { careerId },
    });
    return parseActivePathway(response);
  }

  async getPathwayDetails(pathwayId: string): Promise<PathwayMetadataDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}`,
      { requiresAuth: true },
    );
    return parsePathwayMetadata(response);
  }

  async getStepDetails(stepId: string): Promise<PathwayStepDetailDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathway-steps/${encodeURIComponent(stepId)}`,
      { requiresAuth: true },
    );
    return parsePathwayStep(response);
  }

  async setStartingPoint(
    careerId: string,
    stepId: string | null,
  ): Promise<StartingPointResponseDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/me/pathways/${encodeURIComponent(careerId)}/starting-point`,
      { method: "PUT", requiresAuth: true, body: { stepId } },
    );
    return parseStartingPointResponse(response);
  }
}

export const dashboardApi = new DashboardApi();
