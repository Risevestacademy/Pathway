export type ActivePathwayStepStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";

export interface ActivePathwayCareerDto {
  id: string;
  slug: string;
  title: string;
  roleSummary: string;
  retired: boolean;
}

export interface ActivePathwaySummaryDto {
  id: string;
  title: string;
}

export interface ActivePathwayProgressDto {
  completed: number;
  total: number;
  percentage: number;
  nextStepId?: string | null;
  selfReported: boolean;
  startStepId: string | null;
}

export interface ActivePathwayStepDto {
  id: string;
  order: number;
  title: string;
  skills: { id: string; name: string }[];
  status: ActivePathwayStepStatus;
}

export interface ActivePathwayResponseDto {
  career: ActivePathwayCareerDto | null;
  pathway: ActivePathwaySummaryDto | null;
  progress: ActivePathwayProgressDto | null;
  steps: ActivePathwayStepDto[];
}

export interface SavedPathwayDto {
  career: {
    id: string;
    slug: string;
    title: string;
    retired: boolean;
  };
  isActive: boolean;
  progress: {
    completed: number;
    total: number;
    percentage: number;
  };
}

export interface PathwayMetadataDto {
  id: string;
  career: {
    id: string;
    title: string;
    description: string | null;
    retired: boolean;
    stageCount: number;
    stepCount: number;
    resourceCount: number;
  };
  progress: PathwayProgressDto | null;
  stages: PathwayStageDto[];
}

export interface PathwayProgressDto {
  completed: number;
  total: number;
  percentage: number;
  nextStepId: string | null;
  selfReported: boolean;
}

export interface PathwayProgressResponseDto {
  pathwayId: string;
  progress: {
    completed: number;
    total: number;
    percentage: number;
    selfReported: boolean;
  };
  stages: PathwayProgressStageDto[];
  completedSteps: PathwayCompletedStepDto[];
  nextStep: PathwayProgressStepDto | null;
}

export interface PathwayProgressStageDto {
  id: string;
  title: string;
  order: number;
  progress: PathwayStageProgressDto;
  quiz: { status: string; score?: { correct: number; total: number } } | null;
}

export interface PathwayProgressStageRefDto {
  id: string;
  title: string;
  order: number;
}

export interface PathwayCompletedStepDto {
  id: string;
  title: string;
  order: number;
  stage: PathwayProgressStageRefDto;
  completedAt: string | null;
}

export interface PathwayProgressStepDto {
  id: string;
  title: string;
  order: number;
  stage: PathwayProgressStageRefDto;
}

export interface PathwayProgressScreenDataDto {
  progress: PathwayProgressResponseDto;
  resources: PathwayResourcesDto;
  tasks: PathwayTasksDto;
}

export interface PathwayStepCompletionResponseDto {
  stepId: string;
  status: StepProgressStatus;
  completedAt: string | null;
  progress: {
    completed: number;
    total: number;
    percentage: number;
    nextStepId: string | null;
    selfReported: boolean;
  };
  stageProgress: (PathwayStageProgressDto & { stageId: string }) | null;
  nextStepId: string | null;
  xpAwarded: number;
}

export interface PathwayResourceCompletionResponseDto {
  resourceId: string;
  completed: boolean;
  completedAt: string | null;
  xpAwarded: number;
}

export interface PathwayTaskCompletionResponseDto {
  taskId: string;
  completed: boolean;
  completedAt: string | null;
  xpAwarded: number;
  checklistChecked: number;
  checklistTotal: number;
}

export interface PathwayStageProgressDto {
  completed: number;
  total: number;
  percentage: number;
}

export interface PathwayStageDto {
  id: string;
  title: string;
  order: number;
  description: string | null;
  progress: PathwayStageProgressDto | null;
  quiz: { status: string } | null;
  steps: PathwayStageStepDto[];
}

export type SkillAssessmentStatus = "HAVE" | "DONT_HAVE" | "NOT_SURE";

export interface MySkillsAssessmentDto {
  careerId: string;
  pathwayId: string;
  lastAssessedAt: string | null;
  stages: {
    stageId: string;
    stageTitle: string;
    stageOrder: number;
    skills: {
      skillId: string;
      skillName: string;
      status: SkillAssessmentStatus;
      rating: number | null;
      assessedAt: string | null;
    }[];
  }[];
}

export interface SaveSkillsAssessmentResultDto {
  updated: number;
  allGapsClosed: boolean;
  startStepId: string | null;
  startStepTitle: string | null;
  startStepDescription: string | null;
  stats: {
    have: number;
    dontHave: number;
    notSure: number;
  };
  gaps: {
    skillId: string;
    skillName: string;
    stepId: string;
    stepTitle: string;
    stepOrder: number;
  }[];
}

export interface PathwayStageStepDto {
  id: string;
  title: string;
  order: number;
  status: ActivePathwayStepStatus | null;
  description: string | null;
  skills: string[];
  expectedActivity: string | null;
  careerReadiness: string | null;
  resources: PathwayStepResourceOverviewDto[];
  tasks: PathwayStepTaskOverviewDto[];
}

export interface PathwayStepResourceOverviewDto {
  id: string;
  title: string;
  url: string | null;
  type: string | null;
  costStatus: string | null;
  estimatedWeeks: number | null;
  provider: string | null;
}

export interface PathwayStepTaskOverviewDto {
  id: string;
  title: string;
  goal: string;
  estimatedWeeks: number | null;
  whatToMake: string[];
  hints: string[];
  checklist: string[];
}

export interface PathwayStageResourceDto {
  id: string;
  title: string;
  provider: string;
  type: string;
  costStatus: string;
  estimatedWeeks: number | null;
  isCompleted: boolean;
  completedAt: string | null;
  lastCheckedDate: string | null;
  certificationCost?: string | null;
  certificationCurrency?: string | null;
}

export interface PathwayStageTaskDto {
  id: string;
  title: string;
  goal: string;
  estimatedWeeks: number | null;
  isCompleted: boolean;
  completedAt: string | null;
  checklistChecked: number;
  checklistTotal: number;
}

export interface PathwayResourcesDto {
  pathwayId: string;
  stages: PathwayResourceStageDto[];
  optionalPaidCourses: PathwayStageResourceDto[];
}

export interface PathwayResourceStageDto {
  id: string;
  title: string;
  order: number;
  progress: PathwayStageProgressDto;
  quiz: { status: string };
  steps: {
    id: string;
    title: string;
    order: number;
    status: ActivePathwayStepStatus;
    completedAt: string | null;
    resources: PathwayStageResourceDto[];
  }[];
}

export interface PathwayTasksDto {
  pathwayId: string;
  stages: PathwayTaskStageDto[];
}

export interface PathwayTaskStageDto {
  id: string;
  title: string;
  order: number;
  progress: PathwayStageProgressDto;
  quiz: { status: string; score?: { correct: number; total: number } } | null;
  steps: {
    id: string;
    title: string;
    order: number;
    status: ActivePathwayStepStatus;
    completedAt: string | null;
    tasks: PathwayStageTaskDto[];
  }[];
}

export interface PathwayResourceDetailDto {
  id: string;
  title: string;
  provider: string;
  type: string;
  costStatus: string;
  estimatedWeeks: number | null;
  isCompleted: boolean;
  completedAt: string | null;
  lastCheckedDate: string | null;
  certificationCost?: string | null;
  certificationCurrency?: string | null;
  description: string | null;
  outcomes: string[];
  url: string;
  usageNote: string | null;
  nextTask: { id: string; title: string; goal: string; estimatedWeeks: number | null } | null;
}

export interface PathwayTaskDetailDto {
  id: string;
  title: string;
  goal: string;
  estimatedWeeks: number | null;
  isCompleted: boolean;
  completedAt: string | null;
  checklistChecked: number;
  checklistTotal: number;
  stepId: string;
  whatToMake: string[];
  hints: string[];
  checklist: {
    id: string;
    text: string;
    isChecked: boolean;
    checkedAt: string | null;
  }[];
  helpfulLinks: {
    id: string;
    title: string;
    provider: string;
    type: string;
    costStatus: string;
    url: string;
  }[];
}

export interface PathwayChecklistItemResponseDto {
  itemId: string;
  taskId: string;
  checked: boolean;
  checkedAt: string | null;
  checklistChecked: number;
  checklistTotal: number;
}

export interface StageQuizDto {
  id: string;
  stageId: string;
  questions: {
    id: string;
    prompt: string;
    options: { id: string; text: string }[];
  }[];
}

export interface StageQuizResultDto {
  quizId: string;
  score: { correct: number; total: number };
  passed: boolean;
  revisitStepId: string | null;
  breakdown: {
    questionId: string;
    prompt: string;
    selectedOptionId: string | null;
    selectedOptionText: string | null;
    correctOptionId: string;
    correctOptionText: string;
    isCorrect: boolean;
  }[];
  submittedAt: string;
  xpAwarded?: number;
  nextStepId?: string | null;
  streak?: { current: number; longest: number };
}

export interface PathwayStepDetailDto {
  id: string;
  pathwayId: string;
  careerId: string;
  title: string;
  description: string | null;
  learningObjective: string;
  prerequisites: string | null;
  expectedActivity: string;
  order: number;
  skills: { id: string; name: string }[];
  resources: {
    id: string;
    title: string;
    description: string | null;
    url: string;
    type: "COURSE" | "CERTIFICATION" | "ARTICLE" | "VIDEO" | "BOOK";
    provider: string;
    costStatus: "FREE" | "PAID" | "UNKNOWN";
    certificationCost: string | null;
    curationRationale: string;
    lastCheckedDate: string;
    skills: { id: string; name: string }[];
  }[];
}

export type StepProgressStatus = "COMPLETED" | "NOT_STARTED";

export interface StartingPointResponseDto {
  careerId: string;
  startStepId: string | null;
  progress: ActivePathwayProgressDto;
}

export interface DashboardGoal {
  id: string;
  title: string;
  xp: number;
  completed: boolean;
}

export interface DashboardProject {
  id: string;
  title: string;
  description: string;
  skills: string[];
  progress: number;
  pathwayTitle: string;
}

export interface DashboardAchievement {
  id: string;
  title: string;
  color: string;
}

export interface DashboardSnapshot {
  xp: number;
  streak: number;
  goals: DashboardGoal[];
  completedWeekdays: number[];
  projects: DashboardProject[];
  activity: { daysAgo: number; intensity: 1 | 2 | 3 }[];
  trophyCount: number;
  achievements: DashboardAchievement[];
}

export type DashboardTab = "Home" | "Explore" | "Pathway" | "Opportunities" | "Saved";
export type DashboardLoadStatus = "loading" | "success" | "error";
