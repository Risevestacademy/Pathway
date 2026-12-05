/** Raw API response shapes (temporary backend). Kept separate from domain types. */

export interface CareerListItemDto {
  id: string;
  slug: string;
  title: string;
  description: string;
  iconKey: string;
  targetLevels: string[];
  topicCount: number;
  resourceCount: number;
}

export interface CareersCatalogueDto {
  totals: {
    pathways: number;
    topics: number;
    resources: number;
  };
  items: CareerListItemDto[];
}

export interface SkillDto {
  id: string;
  name: string;
}

export interface ProjectionDto {
  id: string;
  type: string;
  geography: string | null;
  sourceId: string | null;
  period: string | null;
  median: number | string | null;
  percentile25: number | string | null;
  percentile75: number | string | null;
  currency: string | null;
  payPeriod: string | null;
  grossOrNet: string | null;
  experienceLevel: string | null;
  baseYear: number | null;
  baseValue: number | string | null;
  projectedYear: number | null;
  projectedValue: number | string | null;
  growthPercent: number | string | null;
  demandLevel: string | null;
}

export interface CareerOverviewDto {
  title: string;
  description: string | null;
  roleSummary: string | null;
  exampleActivities: string[];
  imageUrl: string | null;
  skills: (SkillDto & { importance?: string })[];
  topicCount: number;
  resourceCount: number;
}

export interface CareerRequirementDto {
  id: string;
  title: string;
  provider: string;
  url: string;
  costStatus: string;
  estimatedWeeks: number | null;
  badgeImageUrl: string | null;
}

export interface CareerRequirementsDto {
  courses: CareerRequirementDto[];
  certifications: CareerRequirementDto[];
}

export interface CareerDetailDto {
  pathwayId: string | null;
  overview: CareerOverviewDto;
  projection: ProjectionDto[];
  requirements: CareerRequirementsDto;
}

export interface PathwayResourceDto {
  id: string;
  title: string;
  description?: unknown;
  url: string;
  type: string;
  provider: string;
  costStatus: string;
  certificationCost?: unknown;
  curationRationale?: string;
  lastCheckedDate?: string;
  skills?: SkillDto[];
}

export interface PathwayStepDto {
  id: string;
  title: string;
  description?: unknown;
  learningObjective: string;
  prerequisites?: unknown;
  expectedActivity: string;
  order: number;
  skills?: SkillDto[];
  resources?: PathwayResourceDto[];
}

export interface PathwayDto {
  id: string;
  careerId: string;
  title: string;
  description?: unknown;
  steps: PathwayStepDto[];
}

export interface PathwayResponseDto {
  pathway: PathwayDto | null;
}
