import { ApiRequestError, apiRequest } from "@shared/api/client";
import type {
  MySkillsAssessmentDto,
  SaveSkillsAssessmentResultDto,
  SkillAssessmentStatus,
} from "../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new ApiRequestError(0, "Invalid skills assessment response", "invalid-response");
}

function isSkillAssessmentStatus(value: unknown): value is SkillAssessmentStatus {
  return value === "HAVE" || value === "DONT_HAVE" || value === "NOT_SURE";
}

function parseAssessment(value: unknown): MySkillsAssessmentDto {
  if (
    !isRecord(value) ||
    typeof value.careerId !== "string" ||
    typeof value.pathwayId !== "string" ||
    (value.lastAssessedAt !== null && typeof value.lastAssessedAt !== "string") ||
    !Array.isArray(value.stages)
  ) {
    return invalidResponse();
  }

  return {
    careerId: value.careerId,
    pathwayId: value.pathwayId,
    lastAssessedAt: value.lastAssessedAt,
    stages: value.stages.map((stage) => {
      if (
        !isRecord(stage) ||
        typeof stage.stageId !== "string" ||
        typeof stage.stageTitle !== "string" ||
        typeof stage.stageOrder !== "number" ||
        !Array.isArray(stage.skills)
      ) {
        return invalidResponse();
      }

      return {
        stageId: stage.stageId,
        stageTitle: stage.stageTitle,
        stageOrder: stage.stageOrder,
        skills: stage.skills.map((skill) => {
          if (
            !isRecord(skill) ||
            typeof skill.skillId !== "string" ||
            typeof skill.skillName !== "string" ||
            !isSkillAssessmentStatus(skill.status) ||
            (skill.rating !== null && typeof skill.rating !== "number") ||
            (skill.assessedAt !== null && typeof skill.assessedAt !== "string")
          ) {
            return invalidResponse();
          }
          return {
            skillId: skill.skillId,
            skillName: skill.skillName,
            status: skill.status,
            rating: skill.rating,
            assessedAt: skill.assessedAt,
          };
        }),
      };
    }),
  };
}

function parseSaveResult(value: unknown): SaveSkillsAssessmentResultDto {
  if (
    !isRecord(value) ||
    typeof value.updated !== "number" ||
    typeof value.allGapsClosed !== "boolean" ||
    (value.startStepId !== null && typeof value.startStepId !== "string") ||
    (value.startStepTitle !== null && typeof value.startStepTitle !== "string") ||
    (value.startStepDescription !== null && typeof value.startStepDescription !== "string") ||
    !isRecord(value.stats) ||
    typeof value.stats.have !== "number" ||
    typeof value.stats.dontHave !== "number" ||
    typeof value.stats.notSure !== "number" ||
    !Array.isArray(value.gaps)
  ) {
    return invalidResponse();
  }

  return {
    updated: value.updated,
    allGapsClosed: value.allGapsClosed,
    startStepId: value.startStepId,
    startStepTitle: value.startStepTitle,
    startStepDescription: value.startStepDescription,
    stats: {
      have: value.stats.have,
      dontHave: value.stats.dontHave,
      notSure: value.stats.notSure,
    },
    gaps: value.gaps.map((gap) => {
      if (
        !isRecord(gap) ||
        typeof gap.skillId !== "string" ||
        typeof gap.skillName !== "string" ||
        typeof gap.stepId !== "string" ||
        typeof gap.stepTitle !== "string" ||
        typeof gap.stepOrder !== "number"
      ) {
        return invalidResponse();
      }
      return {
        skillId: gap.skillId,
        skillName: gap.skillName,
        stepId: gap.stepId,
        stepTitle: gap.stepTitle,
        stepOrder: gap.stepOrder,
      };
    }),
  };
}

export const skillsAssessmentApi = {
  async getAssessment(): Promise<MySkillsAssessmentDto> {
    const response = await apiRequest<unknown>("/api/v1/me/skills/assessment", {
      requiresAuth: true,
    });
    return parseAssessment(response);
  },

  async saveAssessment(
    skills: (
      | { skillId: string; status: "HAVE"; rating: number }
      | { skillId: string; status: "DONT_HAVE" | "NOT_SURE" }
    )[],
  ): Promise<SaveSkillsAssessmentResultDto> {
    const response = await apiRequest<unknown>("/api/v1/me/skills/assessment", {
      method: "PUT",
      requiresAuth: true,
      body: { skills },
    });
    return parseSaveResult(response);
  },

  resetAssessment(): Promise<void> {
    return apiRequest("/api/v1/me/skills/assessment", {
      method: "DELETE",
      requiresAuth: true,
    });
  },

  replaceMySkills(skillIds: string[]): Promise<void> {
    return apiRequest("/api/v1/me/skills", {
      method: "PUT",
      requiresAuth: true,
      body: { skillIds },
    });
  },
};
