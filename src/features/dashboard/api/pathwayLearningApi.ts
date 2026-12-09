import { ApiRequestError, apiRequest } from "@shared/api/client";
import type {
  PathwayResourceDetailDto,
  PathwayProgressResponseDto,
  PathwayResourceCompletionResponseDto,
  PathwayResourcesDto,
  PathwayStageResourceDto,
  PathwayStageTaskDto,
  PathwayTaskDetailDto,
  PathwayStepCompletionResponseDto,
  PathwayTaskCompletionResponseDto,
  PathwayTasksDto,
  PathwayTaskStageDto,
  StageQuizDto,
  StageQuizResultDto,
} from "../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function valueKind(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function logInvalidField(path: string, expected: string, actual: unknown): void {
  if (__DEV__) {
    console.warn(
      `[pathway-resources] parse failed at ${path}: expected ${expected}, got ${valueKind(actual)}`,
    );
  }
}

function invalidResponse(
  path = "response",
  expected = "valid pathway response",
  actual?: unknown,
): never {
  if (__DEV__) {
    console.error(
      `[pathway-resources] parse failed at ${path}: expected ${expected}, got ${valueKind(actual)}`,
    );
  }
  throw new ApiRequestError(0, "Invalid pathway response", "invalid-response");
}

function nullableString(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  logInvalidField(path, "string | null | undefined", value);
  return null;
}

function nullableNumber(value: unknown, path: string): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return value;
  logInvalidField(path, "number | null | undefined", value);
  return null;
}

function optionalNullableString(
  value: unknown,
  path: string,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value === "string") return value;
  logInvalidField(path, "string | null | undefined", value);
  return undefined;
}

function stringOr(value: unknown, path: string, fallback: string): string {
  if (typeof value === "string") return value;
  logInvalidField(path, "string", value);
  return fallback;
}

function numberOr(value: unknown, path: string, fallback: number): number {
  if (typeof value === "number") return value;
  logInvalidField(path, "number", value);
  return fallback;
}

function parseResource(
  value: unknown,
  path = "resource",
): PathwayStageResourceDto {
  const resource = isRecord(value) ? value : {};
  if (!isRecord(value)) logInvalidField(path, "object", value);
  const certificationCost = optionalNullableString(
    resource.certificationCost,
    `${path}.certificationCost`,
  );
  const certificationCurrency = optionalNullableString(
    resource.certificationCurrency,
    `${path}.certificationCurrency`,
  );
  return {
    id: stringOr(resource.id, `${path}.id`, ""),
    title: stringOr(resource.title, `${path}.title`, ""),
    provider: stringOr(resource.provider, `${path}.provider`, ""),
    type: stringOr(resource.type, `${path}.type`, "UNKNOWN"),
    costStatus: stringOr(resource.costStatus, `${path}.costStatus`, "UNKNOWN"),
    estimatedWeeks: nullableNumber(resource.estimatedWeeks, `${path}.estimatedWeeks`),
    isCompleted:
      typeof resource.isCompleted === "boolean"
        ? resource.isCompleted
        : (logInvalidField(`${path}.isCompleted`, "boolean", resource.isCompleted), false),
    completedAt: nullableString(resource.completedAt, `${path}.completedAt`),
    lastCheckedDate: nullableString(
      resource.lastCheckedDate,
      `${path}.lastCheckedDate`,
    ),
    ...(certificationCost === undefined ? {} : { certificationCost }),
    ...(certificationCurrency === undefined ? {} : { certificationCurrency }),
  };
}

function parseTask(value: unknown, path = "task"): PathwayStageTaskDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.goal !== "string" ||
    typeof value.isCompleted !== "boolean" ||
    typeof value.checklistChecked !== "number" ||
    typeof value.checklistTotal !== "number"
  ) {
    return invalidResponse(path, "valid task", value);
  }
  return {
    id: value.id,
    title: value.title,
    goal: value.goal,
    estimatedWeeks: nullableNumber(value.estimatedWeeks, `${path}.estimatedWeeks`),
    isCompleted: value.isCompleted,
    completedAt: nullableString(value.completedAt, `${path}.completedAt`),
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

function parseProgressStageRef(value: unknown) {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.order !== "number"
  ) return invalidResponse();
  return { id: value.id, title: value.title, order: value.order };
}

function parsePathwayProgress(value: unknown): PathwayProgressResponseDto {
  if (
    !isRecord(value) ||
    typeof value.pathwayId !== "string" ||
    !isRecord(value.progress) ||
    typeof value.progress.completed !== "number" ||
    typeof value.progress.total !== "number" ||
    typeof value.progress.percentage !== "number" ||
    typeof value.progress.selfReported !== "boolean" ||
    !Array.isArray(value.stages) ||
    !Array.isArray(value.completedSteps)
  ) return invalidResponse();
  const stages = value.stages.map((stage) => {
    if (
      !isRecord(stage) || typeof stage.id !== "string" || typeof stage.title !== "string" ||
      typeof stage.order !== "number" ||
      (stage.quiz !== null && stage.quiz !== undefined && !isRecord(stage.quiz))
    ) return invalidResponse();
    let quiz: PathwayProgressResponseDto["stages"][number]["quiz"] = null;
    if (isRecord(stage.quiz)) {
      if (typeof stage.quiz.status !== "string") return invalidResponse();
      let score: { correct: number; total: number } | undefined;
      if (stage.quiz.score !== undefined) {
        if (!isRecord(stage.quiz.score) || typeof stage.quiz.score.correct !== "number" || typeof stage.quiz.score.total !== "number") return invalidResponse();
        score = { correct: stage.quiz.score.correct, total: stage.quiz.score.total };
      }
      quiz = { status: stage.quiz.status, ...(score ? { score } : {}) };
    }
    return {
      id: stage.id,
      title: stage.title,
      order: stage.order,
      progress: parseStageProgress(stage.progress),
      quiz,
    };
  });
  const completedSteps = value.completedSteps.map((step) => {
    if (
      !isRecord(step) || typeof step.id !== "string" || typeof step.title !== "string" ||
      typeof step.order !== "number"
    ) return invalidResponse();
    return { id: step.id, title: step.title, order: step.order, stage: parseProgressStageRef(step.stage), completedAt: nullableString(step.completedAt, "progress.completedSteps.completedAt") };
  });
  let nextStep: PathwayProgressResponseDto["nextStep"] = null;
  if (value.nextStep !== null && value.nextStep !== undefined) {
    if (!isRecord(value.nextStep) || typeof value.nextStep.id !== "string" || typeof value.nextStep.title !== "string" || typeof value.nextStep.order !== "number") return invalidResponse();
    nextStep = { id: value.nextStep.id, title: value.nextStep.title, order: value.nextStep.order, stage: parseProgressStageRef(value.nextStep.stage) };
  }
  return {
    pathwayId: value.pathwayId,
    progress: {
      completed: value.progress.completed,
      total: value.progress.total,
      percentage: value.progress.percentage,
      selfReported: value.progress.selfReported,
    },
    stages,
    completedSteps,
    nextStep,
  };
}

function parseCompletionDate(value: unknown): string | null {
  if (value !== null && value !== undefined && typeof value !== "string") {
    return invalidResponse("completedAt", "string | null | undefined", value);
  }
  return value ?? null;
}

function parseStepCompletionResponse(value: unknown): PathwayStepCompletionResponseDto {
  if (
    !isRecord(value) || typeof value.stepId !== "string" ||
    (value.status !== "COMPLETED" && value.status !== "NOT_STARTED") ||
    !isRecord(value.progress) || typeof value.progress.completed !== "number" ||
    typeof value.progress.total !== "number" || typeof value.progress.percentage !== "number" ||
    (value.progress.nextStepId !== null && value.progress.nextStepId !== undefined && typeof value.progress.nextStepId !== "string") ||
    typeof value.progress.selfReported !== "boolean" ||
    (value.stageProgress !== null && value.stageProgress !== undefined && !isRecord(value.stageProgress)) ||
    (value.nextStepId !== null && value.nextStepId !== undefined && typeof value.nextStepId !== "string") || typeof value.xpAwarded !== "number"
  ) return invalidResponse();
  let stageProgress: PathwayStepCompletionResponseDto["stageProgress"] = null;
  if (isRecord(value.stageProgress)) {
    if (typeof value.stageProgress.completed !== "number" || typeof value.stageProgress.total !== "number" || typeof value.stageProgress.percentage !== "number" || typeof value.stageProgress.stageId !== "string") return invalidResponse();
    stageProgress = { completed: value.stageProgress.completed, total: value.stageProgress.total, percentage: value.stageProgress.percentage, stageId: value.stageProgress.stageId };
  }
  return {
    stepId: value.stepId,
    status: value.status,
    completedAt: parseCompletionDate(value.completedAt),
    progress: { completed: value.progress.completed, total: value.progress.total, percentage: value.progress.percentage, nextStepId: nullableString(value.progress.nextStepId, "completion.progress.nextStepId"), selfReported: value.progress.selfReported },
    stageProgress,
    nextStepId: nullableString(value.nextStepId, "completion.nextStepId"),
    xpAwarded: value.xpAwarded,
  };
}

function parseResourceCompletionResponse(value: unknown): PathwayResourceCompletionResponseDto {
  if (!isRecord(value) || typeof value.resourceId !== "string" || typeof value.completed !== "boolean" || typeof value.xpAwarded !== "number") return invalidResponse();
  return { resourceId: value.resourceId, completed: value.completed, completedAt: parseCompletionDate(value.completedAt), xpAwarded: value.xpAwarded };
}

function parseTaskCompletionResponse(value: unknown): PathwayTaskCompletionResponseDto {
  if (!isRecord(value) || typeof value.taskId !== "string" || typeof value.completed !== "boolean" || typeof value.xpAwarded !== "number" || typeof value.checklistChecked !== "number" || typeof value.checklistTotal !== "number") return invalidResponse();
  return { taskId: value.taskId, completed: value.completed, completedAt: parseCompletionDate(value.completedAt), xpAwarded: value.xpAwarded, checklistChecked: value.checklistChecked, checklistTotal: value.checklistTotal };
}

function parseResources(value: unknown): PathwayResourcesDto {
  if (!isRecord(value)) {
    return invalidResponse("resources", "object with stages array", value);
  }
  if (!Array.isArray(value.stages)) {
    return invalidResponse("resources.stages", "array", value.stages);
  }
  const stages = value.stages.map((stage, stageIndex) => {
    const stagePath = `stages[${stageIndex}]`;
    const stageValue = isRecord(stage) ? stage : {};
    if (!isRecord(stage)) logInvalidField(stagePath, "object", stage);
    const stepValues = Array.isArray(stageValue.steps) ? stageValue.steps : [];
    if (!Array.isArray(stageValue.steps)) {
      logInvalidField(`${stagePath}.steps`, "array", stageValue.steps);
    }
    const steps = stepValues.map((step, stepIndex) => {
      const stepPath = `${stagePath}.steps[${stepIndex}]`;
      const stepValue = isRecord(step) ? step : {};
      if (!isRecord(step)) logInvalidField(stepPath, "object", step);
      const rawStatus = stepValue.status;
      const stepStatuses = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED"] as const;
      const status = stepStatuses.includes(rawStatus as (typeof stepStatuses)[number])
        ? rawStatus as (typeof stepStatuses)[number]
        : (logInvalidField(`${stepPath}.status`, "known step status", rawStatus), "NOT_STARTED");
      const resourceValues = Array.isArray(stepValue.resources)
        ? stepValue.resources
        : [];
      if (!Array.isArray(stepValue.resources)) {
        logInvalidField(`${stepPath}.resources`, "array", stepValue.resources);
      }
      return {
        id: stringOr(stepValue.id, `${stepPath}.id`, ""),
        title: stringOr(stepValue.title, `${stepPath}.title`, ""),
        order: numberOr(stepValue.order, `${stepPath}.order`, stepIndex + 1),
        status,
        completedAt: nullableString(
          stepValue.completedAt,
          `${stepPath}.completedAt`,
        ),
        resources: resourceValues.map((resource, resourceIndex) =>
          parseResource(resource, `${stepPath}.resources[${resourceIndex}]`),
        ),
      };
    });
    const progressValue = isRecord(stageValue.progress) ? stageValue.progress : {};
    if (!isRecord(stageValue.progress)) {
      logInvalidField(`${stagePath}.progress`, "object", stageValue.progress);
    }
    const quizValue = isRecord(stageValue.quiz) ? stageValue.quiz : {};
    if (!isRecord(stageValue.quiz)) {
      logInvalidField(`${stagePath}.quiz`, "object", stageValue.quiz);
    }
    return {
      id: stringOr(stageValue.id, `${stagePath}.id`, ""),
      title: stringOr(stageValue.title, `${stagePath}.title`, ""),
      order: numberOr(stageValue.order, `${stagePath}.order`, stageIndex + 1),
      progress: {
        completed: numberOr(progressValue.completed, `${stagePath}.progress.completed`, 0),
        total: numberOr(progressValue.total, `${stagePath}.progress.total`, 0),
        percentage: numberOr(progressValue.percentage, `${stagePath}.progress.percentage`, 0),
      },
      quiz: {
        status: stringOr(quizValue.status, `${stagePath}.quiz.status`, "UNKNOWN"),
      },
      steps,
    };
  });
  const optionalPaidCourseValues = Array.isArray(value.optionalPaidCourses)
    ? value.optionalPaidCourses
    : [];
  if (!Array.isArray(value.optionalPaidCourses)) {
    logInvalidField("optionalPaidCourses", "array", value.optionalPaidCourses);
  }
  const pathwayId = stringOr(value.pathwayId, "pathwayId", "");
  return {
    pathwayId,
    stages,
    optionalPaidCourses: optionalPaidCourseValues.map((resource, index) =>
      parseResource(resource, `optionalPaidCourses[${index}]`),
    ),
  };
}

function parseTasks(value: unknown): PathwayTasksDto {
  if (!isRecord(value) || typeof value.pathwayId !== "string" || !Array.isArray(value.stages)) {
    return invalidResponse();
  }
  const stages = value.stages.map((stage, stageIndex): PathwayTaskStageDto => {
    if (
      !isRecord(stage) ||
      typeof stage.id !== "string" ||
      typeof stage.title !== "string" ||
      typeof stage.order !== "number" ||
      !Array.isArray(stage.steps)
    ) {
      return invalidResponse();
    }
    const quiz = isRecord(stage.quiz) && typeof stage.quiz.status === "string"
      ? { status: stage.quiz.status }
      : null;
    if (stage.quiz !== null && stage.quiz !== undefined && quiz === null) {
      logInvalidField(`tasks.stages[${stageIndex}].quiz`, "object with string status | null", stage.quiz);
    }
    const steps = stage.steps.map((step) => {
      if (
        !isRecord(step) ||
        typeof step.id !== "string" ||
        typeof step.title !== "string" ||
        typeof step.order !== "number" ||
        !Array.isArray(step.tasks)
      ) {
        return invalidResponse();
      }
      const stepStatuses = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED"] as const;
      const status = stepStatuses.includes(step.status as (typeof stepStatuses)[number])
        ? step.status as (typeof stepStatuses)[number]
        : (logInvalidField(`tasks.stages[${stageIndex}].steps.${step.id}.status`, "known step status", step.status), "NOT_STARTED");
      return {
        id: step.id,
        title: step.title,
        order: step.order,
        status,
        completedAt: nullableString(step.completedAt, `tasks.stages[${stageIndex}].steps.${step.id}.completedAt`),
        tasks: step.tasks.map((task, index) => parseTask(task, `tasks.stages[${stageIndex}].steps.${step.id}.tasks[${index}]`)),
      };
    });
    return {
      id: stage.id,
      title: stage.title,
      order: stage.order,
      progress: parseStageProgress(stage.progress),
      quiz,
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
    typeof value.isCompleted !== "boolean" ||
    !Array.isArray(value.outcomes) ||
    !value.outcomes.every((outcome) => typeof outcome === "string") ||
    typeof value.url !== "string"
  ) {
    return invalidResponse();
  }
  let nextTask: PathwayResourceDetailDto["nextTask"] = null;
  if (value.nextTask !== null && value.nextTask !== undefined) {
    if (
      !isRecord(value.nextTask) ||
      typeof value.nextTask.id !== "string" ||
      typeof value.nextTask.title !== "string" ||
      typeof value.nextTask.goal !== "string"
    ) {
      logInvalidField("resource.nextTask", "valid task object | null | undefined", value.nextTask);
    } else {
      nextTask = {
        id: value.nextTask.id,
        title: value.nextTask.title,
        goal: value.nextTask.goal,
        estimatedWeeks: nullableNumber(value.nextTask.estimatedWeeks, "resource.nextTask.estimatedWeeks"),
      };
    }
  }
  const certificationCost = optionalNullableString(value.certificationCost, "resource.certificationCost");
  const certificationCurrency = optionalNullableString(value.certificationCurrency, "resource.certificationCurrency");
  return {
    id: value.id,
    title: value.title,
    provider: value.provider,
    type: value.type,
    costStatus: value.costStatus,
    estimatedWeeks: nullableNumber(value.estimatedWeeks, "resource.estimatedWeeks"),
    isCompleted: value.isCompleted,
    completedAt: nullableString(value.completedAt, "resource.completedAt"),
    lastCheckedDate: nullableString(value.lastCheckedDate, "resource.lastCheckedDate"),
    ...(certificationCost === undefined ? {} : { certificationCost }),
    ...(certificationCurrency === undefined ? {} : { certificationCurrency }),
    description: nullableString(value.description, "resource.description"),
    outcomes: value.outcomes,
    url: value.url,
    usageNote: nullableString(value.usageNote, "resource.usageNote"),
    nextTask,
  };
}

function parseTaskDetail(value: unknown): PathwayTaskDetailDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.goal !== "string" ||
    typeof value.isCompleted !== "boolean" ||
    typeof value.checklistChecked !== "number" ||
    typeof value.checklistTotal !== "number" ||
    typeof value.stepId !== "string" ||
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
    estimatedWeeks: nullableNumber(value.estimatedWeeks, "task.estimatedWeeks"),
    isCompleted: value.isCompleted,
    completedAt: nullableString(value.completedAt, "task.completedAt"),
    checklistChecked: value.checklistChecked,
    checklistTotal: value.checklistTotal,
    stepId: value.stepId,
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
      return { id: item.id, text: item.text, isChecked: item.isChecked, checkedAt: nullableString(item.checkedAt, "task.checklist.checkedAt") };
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
      typeof value.nextStepId !== "string") ||
    (value.streak !== undefined &&
      (!isRecord(value.streak) ||
        typeof value.streak.current !== "number" ||
        typeof value.streak.longest !== "number"))
  ) {
    return invalidResponse();
  }
  const streak =
    isRecord(value.streak) &&
    typeof value.streak.current === "number" &&
    typeof value.streak.longest === "number"
      ? { current: value.streak.current, longest: value.streak.longest }
      : undefined;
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
    ...(streak ? { streak } : {}),
  };
}

export class PathwayLearningApi {
  async getProgress(pathwayId: string): Promise<PathwayProgressResponseDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/progress`,
      { requiresAuth: true },
    );
    return parsePathwayProgress(response);
  }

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
    await this.setStepCompletionAndRead(pathwayId, stepId, completed);
  }

  async setStepCompletionAndRead(pathwayId: string, stepId: string, completed: boolean): Promise<PathwayStepCompletionResponseDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/steps/${encodeURIComponent(stepId)}/completion`,
      { method: "PUT", requiresAuth: true, body: { completed } },
    );
    return parseStepCompletionResponse(response);
  }

  async setResourceCompletion(pathwayId: string, resourceId: string, completed: boolean): Promise<void> {
    await this.setResourceCompletionAndRead(pathwayId, resourceId, completed);
  }

  async setResourceCompletionAndRead(
    pathwayId: string,
    resourceId: string,
    completed: boolean,
  ): Promise<PathwayResourceCompletionResponseDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/resources/${encodeURIComponent(resourceId)}/completion`,
      { method: "PUT", requiresAuth: true, body: { completed } },
    );
    return parseResourceCompletionResponse(response);
  }

  async setTaskCompletion(pathwayId: string, taskId: string, completed: boolean): Promise<void> {
    await this.setTaskCompletionAndRead(pathwayId, taskId, completed);
  }

  async setTaskCompletionAndRead(pathwayId: string, taskId: string, completed: boolean): Promise<PathwayTaskCompletionResponseDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/tasks/${encodeURIComponent(taskId)}/completion`,
      { method: "PUT", requiresAuth: true, body: { completed } },
    );
    return parseTaskCompletionResponse(response);
  }

  async setTaskChecklistItem(
    pathwayId: string,
    taskId: string,
    itemId: string,
    checked: boolean,
  ): Promise<void> {
    await this.setTaskChecklistItemAndRead(pathwayId, taskId, itemId, checked);
  }

  async setTaskChecklistItemAndRead(
    pathwayId: string, taskId: string, itemId: string, checked: boolean,
  ): Promise<import("../types").PathwayChecklistItemResponseDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/pathways/${encodeURIComponent(pathwayId)}/tasks/${encodeURIComponent(taskId)}/checklist/${encodeURIComponent(itemId)}`,
      { method: "PUT", requiresAuth: true, body: { checked } },
    );
    if (!isRecord(response) || typeof response.itemId !== "string" || typeof response.taskId !== "string" || typeof response.checked !== "boolean" || typeof response.checklistChecked !== "number" || typeof response.checklistTotal !== "number") return invalidResponse();
    return { itemId: response.itemId, taskId: response.taskId, checked: response.checked, checkedAt: nullableString(response.checkedAt, "checklist.checkedAt"), checklistChecked: response.checklistChecked, checklistTotal: response.checklistTotal };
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
