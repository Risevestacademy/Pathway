import { ApiRequestError, apiRequest } from "@shared/api/client";
import type {
  PathwayResourceDetailDto,
  PathwayResourcesDto,
  PathwayStageResourceDto,
  PathwayStageTaskDto,
  PathwayTaskDetailDto,
  PathwayTasksDto,
  PathwayTaskStageDto,
  StageQuizDto,
  StageQuizResultDto,
} from "../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new ApiRequestError(0, "Invalid pathway response", "invalid-response");
}

function parseResource(value: unknown): PathwayStageResourceDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.provider !== "string" ||
    typeof value.type !== "string" ||
    typeof value.costStatus !== "string" ||
    (value.estimatedWeeks !== null && typeof value.estimatedWeeks !== "number") ||
    typeof value.isCompleted !== "boolean" ||
    (value.completedAt !== null && typeof value.completedAt !== "string")
  ) {
    return invalidResponse();
  }
  return {
    id: value.id,
    title: value.title,
    provider: value.provider,
    type: value.type,
    costStatus: value.costStatus,
    estimatedWeeks: value.estimatedWeeks,
    isCompleted: value.isCompleted,
    completedAt: value.completedAt,
  };
}

function parseTask(value: unknown): PathwayStageTaskDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.goal !== "string" ||
    (value.estimatedWeeks !== null && typeof value.estimatedWeeks !== "number") ||
    typeof value.isCompleted !== "boolean" ||
    (value.completedAt !== null && typeof value.completedAt !== "string") ||
    typeof value.checklistChecked !== "number" ||
    typeof value.checklistTotal !== "number"
  ) {
    return invalidResponse();
  }
  return {
    id: value.id,
    title: value.title,
    goal: value.goal,
    estimatedWeeks: value.estimatedWeeks,
    isCompleted: value.isCompleted,
    completedAt: value.completedAt,
    checklistChecked: value.checklistChecked,
    checklistTotal: value.checklistTotal,
  };
}

function parseStageProgress(value: unknown) {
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

function parseResources(value: unknown): PathwayResourcesDto {
  if (!isRecord(value) || typeof value.pathwayId !== "string" || !Array.isArray(value.stages)) {
    return invalidResponse();
  }
  const stages = value.stages.map((stage) => {
    if (
      !isRecord(stage) ||
      typeof stage.id !== "string" ||
      typeof stage.title !== "string" ||
      typeof stage.order !== "number" ||
      !isRecord(stage.quiz) ||
      typeof stage.quiz.status !== "string" ||
      !Array.isArray(stage.steps)
    ) {
      return invalidResponse();
    }
    const steps = stage.steps.map((step) => {
      if (
        !isRecord(step) ||
        typeof step.id !== "string" ||
        typeof step.title !== "string" ||
        typeof step.order !== "number" ||
        !["NOT_STARTED", "IN_PROGRESS", "COMPLETED"].includes(String(step.status)) ||
        (step.completedAt !== null && typeof step.completedAt !== "string") ||
        !Array.isArray(step.resources)
      ) {
        return invalidResponse();
      }
      return {
        id: step.id,
        title: step.title,
        order: step.order,
        status: step.status as "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED",
        completedAt: step.completedAt,
        resources: step.resources.map(parseResource),
      };
    });
    return {
      id: stage.id,
      title: stage.title,
      order: stage.order,
      progress: parseStageProgress(stage.progress),
      quiz: { status: stage.quiz.status },
      steps,
    };
  });
  if (!Array.isArray(value.optionalPaidCourses)) return invalidResponse();
  return {
    pathwayId: value.pathwayId,
    stages,
    optionalPaidCourses: value.optionalPaidCourses.map(parseResource),
  };
}

function parseTasks(value: unknown): PathwayTasksDto {
  if (!isRecord(value) || typeof value.pathwayId !== "string" || !Array.isArray(value.stages)) {
    return invalidResponse();
  }
  const stages = value.stages.map((stage): PathwayTaskStageDto => {
    if (
      !isRecord(stage) ||
      typeof stage.id !== "string" ||
      typeof stage.title !== "string" ||
      typeof stage.order !== "number" ||
      !isRecord(stage.quiz) ||
      typeof stage.quiz.status !== "string" ||
      !Array.isArray(stage.steps)
    ) {
      return invalidResponse();
    }
    const steps = stage.steps.map((step) => {
      if (
        !isRecord(step) ||
        typeof step.id !== "string" ||
        typeof step.title !== "string" ||
        typeof step.order !== "number" ||
        !["NOT_STARTED", "IN_PROGRESS", "COMPLETED"].includes(String(step.status)) ||
        (step.completedAt !== null && typeof step.completedAt !== "string") ||
        !Array.isArray(step.tasks)
      ) {
        return invalidResponse();
      }
      return {
        id: step.id,
        title: step.title,
        order: step.order,
        status: step.status as "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED",
        completedAt: step.completedAt,
        tasks: step.tasks.map(parseTask),
      };
    });
    return {
      id: stage.id,
      title: stage.title,
      order: stage.order,
      progress: parseStageProgress(stage.progress),
      quiz: { status: stage.quiz.status },
      steps,
    };
  });
  return { pathwayId: value.pathwayId, stages };
}

function parseResourceDetail(value: unknown): PathwayResourceDetailDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.provider !== "string" ||
    typeof value.type !== "string" ||
    typeof value.costStatus !== "string" ||
    (value.estimatedWeeks !== null && typeof value.estimatedWeeks !== "number") ||
    typeof value.isCompleted !== "boolean" ||
    (value.completedAt !== null && typeof value.completedAt !== "string") ||
    (value.description !== null && typeof value.description !== "string") ||
    !Array.isArray(value.outcomes) ||
    !value.outcomes.every((outcome) => typeof outcome === "string") ||
    typeof value.url !== "string" ||
    (value.usageNote !== null && typeof value.usageNote !== "string")
  ) {
    return invalidResponse();
  }
  let nextTask: PathwayResourceDetailDto["nextTask"] = null;
  if (value.nextTask !== null) {
    if (
      !isRecord(value.nextTask) ||
      typeof value.nextTask.id !== "string" ||
      typeof value.nextTask.title !== "string" ||
      typeof value.nextTask.goal !== "string" ||
      (value.nextTask.estimatedWeeks !== null && typeof value.nextTask.estimatedWeeks !== "number")
    ) {
      return invalidResponse();
    }
    nextTask = {
      id: value.nextTask.id,
      title: value.nextTask.title,
      goal: value.nextTask.goal,
      estimatedWeeks: value.nextTask.estimatedWeeks,
    };
  }
  return {
    id: value.id,
    title: value.title,
    provider: value.provider,
    type: value.type,
    costStatus: value.costStatus,
    estimatedWeeks: value.estimatedWeeks,
    isCompleted: value.isCompleted,
    completedAt: value.completedAt,
    description: value.description,
    outcomes: value.outcomes,
    url: value.url,
    usageNote: value.usageNote,
    nextTask,
  };
}

function parseTaskDetail(value: unknown): PathwayTaskDetailDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.goal !== "string" ||
    (value.estimatedWeeks !== null && typeof value.estimatedWeeks !== "number") ||
    typeof value.isCompleted !== "boolean" ||
    typeof value.checklistChecked !== "number" ||
    typeof value.checklistTotal !== "number" ||
    !Array.isArray(value.whatToMake) ||
    !value.whatToMake.every((item) => typeof item === "string") ||
    !Array.isArray(value.hints) ||
    !value.hints.every((item) => typeof item === "string") ||
    !Array.isArray(value.checklist) ||
    !Array.isArray(value.helpfulLinks)
  ) {
    return invalidResponse();
  }
  return {
    id: value.id,
    title: value.title,
    goal: value.goal,
    estimatedWeeks: value.estimatedWeeks,
    isCompleted: value.isCompleted,
    checklistChecked: value.checklistChecked,
    checklistTotal: value.checklistTotal,
    whatToMake: value.whatToMake,
    hints: value.hints,
    checklist: value.checklist.map((item) => {
      if (
        !isRecord(item) ||
        typeof item.id !== "string" ||
        typeof item.text !== "string" ||
        typeof item.isChecked !== "boolean"
      ) {
        return invalidResponse();
      }
      return { id: item.id, text: item.text, isChecked: item.isChecked };
    }),
    helpfulLinks: value.helpfulLinks.map((item) => {
      if (
        !isRecord(item) ||
        typeof item.id !== "string" ||
        typeof item.title !== "string" ||
        typeof item.provider !== "string" ||
        typeof item.type !== "string" ||
        typeof item.costStatus !== "string" ||
        typeof item.url !== "string"
      ) {
        return invalidResponse();
      }
      return {
        id: item.id,
        title: item.title,
        provider: item.provider,
        type: item.type,
        costStatus: item.costStatus,
        url: item.url,
      };
    }),
  };
}

function parseQuiz(value: unknown): StageQuizDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.stageId !== "string" ||
    !Array.isArray(value.questions)
  ) {
    return invalidResponse();
  }
  return {
    id: value.id,
    stageId: value.stageId,
    questions: value.questions.map((question) => {
      if (
        !isRecord(question) ||
        typeof question.id !== "string" ||
        typeof question.prompt !== "string" ||
        !Array.isArray(question.options)
      ) {
        return invalidResponse();
      }
      return {
        id: question.id,
        prompt: question.prompt,
        options: question.options.map((option) => {
          if (
            !isRecord(option) ||
            typeof option.id !== "string" ||
            typeof option.text !== "string"
          ) {
            return invalidResponse();
          }
          return { id: option.id, text: option.text };
        }),
      };
    }),
  };
}

function parseQuizResult(value: unknown): StageQuizResultDto {
  if (
    !isRecord(value) ||
    typeof value.quizId !== "string" ||
    !isRecord(value.score) ||
    typeof value.score.correct !== "number" ||
    typeof value.score.total !== "number" ||
    typeof value.passed !== "boolean" ||
    (value.revisitStepId !== null && typeof value.revisitStepId !== "string") ||
    !Array.isArray(value.breakdown) ||
    typeof value.submittedAt !== "string" ||
    (value.xpAwarded !== undefined && typeof value.xpAwarded !== "number") ||
    (value.nextStepId !== undefined &&
      value.nextStepId !== null &&
      typeof value.nextStepId !== "string")
  ) {
    return invalidResponse();
  }
  return {
    quizId: value.quizId,
    score: { correct: value.score.correct, total: value.score.total },
    passed: value.passed,
    revisitStepId: value.revisitStepId,
    breakdown: value.breakdown.map((item) => {
      if (
        !isRecord(item) ||
        typeof item.questionId !== "string" ||
        typeof item.prompt !== "string" ||
        (item.selectedOptionId !== null && typeof item.selectedOptionId !== "string") ||
        (item.selectedOptionText !== null && typeof item.selectedOptionText !== "string") ||
        typeof item.correctOptionId !== "string" ||
        typeof item.correctOptionText !== "string" ||
        typeof item.isCorrect !== "boolean"
      ) {
        return invalidResponse();
      }
      return {
        questionId: item.questionId,
        prompt: item.prompt,
        selectedOptionId: item.selectedOptionId,
        selectedOptionText: item.selectedOptionText,
        correctOptionId: item.correctOptionId,
        correctOptionText: item.correctOptionText,
        isCorrect: item.isCorrect,
      };
    }),
    submittedAt: value.submittedAt,
    ...(typeof value.xpAwarded === "number" ? { xpAwarded: value.xpAwarded } : {}),
    ...(typeof value.nextStepId === "string" || value.nextStepId === null
      ? { nextStepId: value.nextStepId }
      : {}),
  };
}

export class PathwayLearningApi {
  async getResources(pathwayId: string): Promise<PathwayResourcesDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/resources`,
      { requiresAuth: true },
    );
    return parseResources(response);
  }

  async getTasks(pathwayId: string): Promise<PathwayTasksDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/tasks`,
      { requiresAuth: true },
    );
    return parseTasks(response);
  }

  async getResource(
    pathwayId: string,
    resourceId: string,
    stepId?: string,
  ): Promise<PathwayResourceDetailDto> {
    const stepQuery = stepId ? `?stepId=${encodeURIComponent(stepId)}` : "";
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/resources/${encodeURIComponent(resourceId)}${stepQuery}`,
      { requiresAuth: true },
    );
    return parseResourceDetail(response);
  }

  async getTask(pathwayId: string, taskId: string): Promise<PathwayTaskDetailDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/tasks/${encodeURIComponent(taskId)}`,
      { requiresAuth: true },
    );
    return parseTaskDetail(response);
  }

  async setStepCompletion(pathwayId: string, stepId: string, completed: boolean): Promise<void> {
    await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/steps/${encodeURIComponent(stepId)}/completion`,
      { method: "PUT", requiresAuth: true, body: { completed } },
    );
  }

  async setResourceCompletion(
    pathwayId: string,
    resourceId: string,
    completed: boolean,
  ): Promise<void> {
    await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/resources/${encodeURIComponent(resourceId)}/completion`,
      { method: "PUT", requiresAuth: true, body: { completed } },
    );
  }

  async setTaskCompletion(pathwayId: string, taskId: string, completed: boolean): Promise<void> {
    await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/tasks/${encodeURIComponent(taskId)}/completion`,
      { method: "PUT", requiresAuth: true, body: { completed } },
    );
  }

  async setTaskChecklistItem(
    pathwayId: string,
    taskId: string,
    itemId: string,
    checked: boolean,
  ): Promise<void> {
    await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/tasks/${encodeURIComponent(taskId)}/checklist/${encodeURIComponent(itemId)}`,
      { method: "PUT", requiresAuth: true, body: { checked } },
    );
  }

  async getStageQuiz(pathwayId: string, stageId: string): Promise<StageQuizDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/stages/${encodeURIComponent(stageId)}/quiz`,
      { requiresAuth: true },
    );
    return parseQuiz(response);
  }

  async submitStageQuiz(
    pathwayId: string,
    stageId: string,
    answers: { questionId: string; optionId: string }[],
  ): Promise<StageQuizResultDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/stages/${encodeURIComponent(stageId)}/quiz/submit`,
      { method: "POST", requiresAuth: true, body: { answers } },
    );
    return parseQuizResult(response);
  }

  async getStageQuizResult(pathwayId: string, stageId: string): Promise<StageQuizResultDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/stages/${encodeURIComponent(stageId)}/quiz/result`,
      { requiresAuth: true },
    );
    return parseQuizResult(response);
  }
}

export const pathwayLearningApi = new PathwayLearningApi();
