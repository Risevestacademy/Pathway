import { ApiRequestError, apiRequest } from "@shared/api/client";
import type {
  OpportunityDetailDto,
  OpportunitySummaryDto,
  OpportunityType,
} from "../types/opportunity";

export interface OpportunityListParams {
  type?: OpportunityType;
  careerId?: string;
  excludeId?: string;
  search?: string;
  page?: number;
  limit?: number;
  saved?: boolean;
}

const OPPORTUNITY_TYPES: OpportunityType[] = [
  "INTERNSHIP",
  "JOB",
  "FELLOWSHIP",
  "HACKATHON",
  "SCHOLARSHIP",
  "PROGRAMME",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new ApiRequestError(0, "Invalid opportunities response", "invalid-response");
}

function parseSkills(value: unknown): { id: string; name: string }[] {
  if (!Array.isArray(value)) return invalidResponse();
  return value.map((skill) => {
    if (
      !isRecord(skill) ||
      typeof skill.id !== "string" ||
      typeof skill.name !== "string"
    ) {
      return invalidResponse();
    }
    return { id: skill.id, name: skill.name };
  });
}

function parseSummary(value: unknown): OpportunitySummaryDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    !OPPORTUNITY_TYPES.includes(value.type as OpportunityType) ||
    typeof value.organisation !== "string" ||
    typeof value.location !== "string" ||
    typeof value.status !== "string" ||
    (value.deadline !== null && typeof value.deadline !== "string") ||
    typeof value.summary !== "string" ||
    (value.isSaved !== undefined && typeof value.isSaved !== "boolean") ||
    (value.skills !== undefined && !Array.isArray(value.skills))
  ) {
    return invalidResponse();
  }
  return {
    id: value.id,
    title: value.title,
    type: value.type as OpportunityType,
    organisation: value.organisation,
    location: value.location,
    status: value.status,
    deadline: value.deadline,
    summary: value.summary,
    ...(typeof value.isSaved === "boolean" ? { isSaved: value.isSaved } : {}),
    ...(Array.isArray(value.skills) ? { skills: parseSkills(value.skills) } : {}),
  };
}

function parseDetail(value: unknown): OpportunityDetailDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    !OPPORTUNITY_TYPES.includes(value.type as OpportunityType) ||
    typeof value.organisation !== "string" ||
    typeof value.location !== "string" ||
    typeof value.status !== "string" ||
    (value.deadline !== null && typeof value.deadline !== "string") ||
    (value.summary !== undefined && typeof value.summary !== "string") ||
    (value.isSaved !== undefined && typeof value.isSaved !== "boolean") ||
    typeof value.description !== "string" ||
    !Array.isArray(value.responsibilities) ||
    !value.responsibilities.every((item) => typeof item === "string") ||
    !Array.isArray(value.audience) ||
    !value.audience.every((item) => typeof item === "string") ||
    (value.pay !== null && typeof value.pay !== "string") ||
    (value.duration !== null && typeof value.duration !== "string") ||
    (value.startDate !== null && typeof value.startDate !== "string") ||
    typeof value.applyUrl !== "string" ||
    !Array.isArray(value.careers) ||
    !Array.isArray(value.skills)
  ) {
    return invalidResponse();
  }
  const careers = value.careers.map((career) => {
    if (
      !isRecord(career) ||
      typeof career.id !== "string" ||
      typeof career.title !== "string"
    ) {
      return invalidResponse();
    }
    return { id: career.id, title: career.title };
  });
  return {
    id: value.id,
    title: value.title,
    type: value.type as OpportunityType,
    organisation: value.organisation,
    location: value.location,
    status: value.status,
    deadline: value.deadline,
    ...(typeof value.summary === "string" ? { summary: value.summary } : {}),
    ...(typeof value.isSaved === "boolean" ? { isSaved: value.isSaved } : {}),
    description: value.description,
    responsibilities: value.responsibilities,
    audience: value.audience,
    pay: value.pay,
    duration: value.duration,
    startDate: value.startDate,
    applyUrl: value.applyUrl,
    careers,
    skills: parseSkills(value.skills),
  };
}

function buildQuery(params: OpportunityListParams): string {
  const query = new URLSearchParams();
  if (params.type) query.set("type", params.type);
  if (params.careerId) query.set("careerId", params.careerId);
  if (params.excludeId) query.set("excludeId", params.excludeId);
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  if (params.saved !== undefined) query.set("saved", String(params.saved));
  const serialized = query.toString();
  return serialized ? `?${serialized}` : "";
}

export const opportunitiesApi = {
  async list(params: OpportunityListParams = {}): Promise<OpportunitySummaryDto[]> {
    const response = await apiRequest<unknown>(
      `/api/v1/opportunities${buildQuery(params)}`,
      params.saved ? { requiresAuth: true } : { optionalAuth: true },
    );
    if (!Array.isArray(response)) return invalidResponse();
    return response.map(parseSummary);
  },

  async getById(opportunityId: string): Promise<OpportunityDetailDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/opportunities/${encodeURIComponent(opportunityId)}`,
      { optionalAuth: true },
    );
    return parseDetail(response);
  },

  save(opportunityId: string): Promise<void> {
    return apiRequest(
      `/api/v1/opportunities/${encodeURIComponent(opportunityId)}/save`,
      { method: "PUT", requiresAuth: true },
    );
  },

  unsave(opportunityId: string): Promise<void> {
    return apiRequest(
      `/api/v1/opportunities/${encodeURIComponent(opportunityId)}/save`,
      { method: "DELETE", requiresAuth: true },
    );
  },
};
