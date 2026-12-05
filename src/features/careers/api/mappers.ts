import type {
  Career,
  CareerDetail,
  CareerRequirement,
  OutlookEntry,
  Pathway,
  PathwayResource,
  PathwayStep,
  Skill,
} from "../types";
import type {
  CareerDetailDto,
  CareerListItemDto,
  CareerRequirementDto,
  ProjectionDto,
  PathwayDto,
  PathwayResourceDto,
  PathwayStepDto,
  SkillDto,
} from "./dtos";

export function toCareer(dto: CareerListItemDto): Career {
  return {
    id: dto.id,
    slug: dto.slug,
    title: dto.title,
    shortDescription: dto.description,
  };
}

function toSkill(dto: SkillDto): Skill {
  return { id: dto.id, name: dto.name };
}

function toNullableNumber(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toOutlookEntry(dto: ProjectionDto): OutlookEntry {
  return {
    id: dto.id,
    type: dto.type,
    geography: dto.geography,
    source: dto.sourceId,
    period: dto.period,
    median: toNullableNumber(dto.median),
    percentile25: toNullableNumber(dto.percentile25),
    percentile75: toNullableNumber(dto.percentile75),
    currency: dto.currency,
    payPeriod: dto.payPeriod,
    grossOrNet: dto.grossOrNet,
    growthPercent: toNullableNumber(dto.growthPercent),
    demandLevel: dto.demandLevel,
  };
}

function toRequirement(dto: CareerRequirementDto): CareerRequirement {
  return {
    id: dto.id,
    title: dto.title,
    provider: dto.provider,
    url: dto.url,
    costStatus: dto.costStatus,
    estimatedWeeks: dto.estimatedWeeks,
    badgeImageUrl: dto.badgeImageUrl,
  };
}

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function toCareerDetail(dto: CareerDetailDto, id: string): CareerDetail {
  const overview = dto.overview;
  const title = overview.title;
  return {
    id,
    slug: toSlug(title) || id,
    title,
    description: overview.description,
    roleSummary: overview.roleSummary,
    exampleActivities: overview.exampleActivities,
    field: null,
    targetLevels: [],
    skills: overview.skills.map(toSkill),
    outlook: dto.projection.map(toOutlookEntry),
    requirements: {
      courses: dto.requirements.courses.map(toRequirement),
      certifications: dto.requirements.certifications.map(toRequirement),
    },
    pathway: dto.pathwayId
      ? { id: dto.pathwayId, title, stepCount: null }
      : null,
  };
}

function toResource(dto: PathwayResourceDto): PathwayResource {
  return {
    id: dto.id,
    title: dto.title,
    url: dto.url ?? null,
    type: dto.type ?? null,
    provider: dto.provider ?? null,
    costStatus: dto.costStatus ?? null,
  };
}

function toStep(dto: PathwayStepDto): PathwayStep {
  return {
    id: dto.id,
    title: dto.title,
    description: typeof dto.description === "string" ? dto.description : null,
    learningObjective: dto.learningObjective ?? null,
    order: dto.order,
    skills: (dto.skills ?? []).map(toSkill),
    resources: (dto.resources ?? []).map(toResource),
  };
}

export function toPathway(dto: PathwayDto): Pathway {
  return {
    id: dto.id,
    careerId: dto.careerId,
    title: dto.title,
    description: typeof dto.description === "string" ? dto.description : null,
    steps: dto.steps.map(toStep).sort((a, b) => a.order - b.order),
  };
}
