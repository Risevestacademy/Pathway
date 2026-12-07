import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { PathwayHubScreen } from "../screens/PathwayHubScreen";
import { useActivePathway } from "../hooks/useDashboardQueries";
import { dashboardApi } from "../api/dashboardApi";
import { pathwayLearningApi } from "../api/pathwayLearningApi";
import { skillsAssessmentApi } from "../api/skillsAssessmentApi";

jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: () => ({ state: { status: "authenticated", user: { id: "pathway-user" } } }),
}));
jest.mock("../hooks/useDashboardQueries", () => ({
  useActivePathway: jest.fn(),
}));
jest.mock("../api/dashboardApi", () => ({
  dashboardApi: { getPathwayDetails: jest.fn() },
}));
jest.mock("../api/pathwayLearningApi", () => ({
  pathwayLearningApi: {
    getResources: jest.fn(),
    getTasks: jest.fn(),
    getResource: jest.fn(),
    getTask: jest.fn(),
    setStepCompletion: jest.fn(),
    setResourceCompletion: jest.fn(),
    setTaskCompletion: jest.fn(),
    setTaskChecklistItem: jest.fn(),
    getStageQuiz: jest.fn(),
    getStageQuizResult: jest.fn(),
    submitStageQuiz: jest.fn(),
  },
}));
jest.mock("../api/skillsAssessmentApi", () => ({
  skillsAssessmentApi: {
    getAssessment: jest.fn(),
    saveAssessment: jest.fn(),
    resetAssessment: jest.fn(),
  },
}));
jest.mock("../components/DashboardScreenFrame", () => ({
  DashboardScreenFrame: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const activePathway = {
  career: {
    id: "career-1",
    slug: "data-analyst",
    title: "Data Analyst",
    roleSummary: "Turn data into useful insights.",
    retired: false,
  },
  pathway: { id: "pathway-1", title: "Data Analyst Pathway" },
  progress: {
    completed: 0,
    total: 1,
    percentage: 0,
    nextStepId: "step-1",
    selfReported: true,
    startStepId: "step-1",
  },
  steps: [],
};

const pathway = {
  id: "pathway-1",
  career: {
    id: "career-1",
    title: "Data Analyst",
    description: "Turn data into useful insights.",
    retired: false,
    stageCount: 1,
    stepCount: 1,
    resourceCount: 1,
  },
  progress: {
    completed: 0,
    total: 1,
    percentage: 0,
    nextStepId: "step-1",
    selfReported: true,
  },
  stages: [
    {
      id: "stage-1",
      title: "Foundations",
      order: 1,
      description: "Learn the foundations.",
      progress: { completed: 0, total: 1, percentage: 0 },
      quiz: { status: "NOT_TAKEN" },
      steps: [
        {
          id: "step-1",
          title: "Learn data basics",
          order: 1,
          status: "NOT_STARTED" as const,
          description: "Build core skills.",
          skills: ["SQL"],
          expectedActivity: "Write SQL queries.",
          careerReadiness: "Analyze a dataset.",
          resources: [],
          tasks: [],
        },
      ],
    },
  ],
};

describe("PathwayHubScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useActivePathway).mockReturnValue({
      activePathway,
      data: activePathway,
      status: "success",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: false,
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
      retry: jest.fn(),
    });
    jest.mocked(dashboardApi.getPathwayDetails).mockResolvedValue(pathway);
    jest.mocked(pathwayLearningApi.getResources).mockResolvedValue({
      pathwayId: "pathway-1",
      stages: [
        {
          id: "stage-1",
          title: "Foundations",
          order: 1,
          progress: { completed: 0, total: 1, percentage: 0 },
          quiz: { status: "NOT_TAKEN" },
          steps: [
            {
              id: "step-1",
              title: "Learn data basics",
              order: 1,
              status: "NOT_STARTED",
              completedAt: null,
              resources: [
                {
                  id: "resource-1",
                  title: "SQL for beginners",
                  provider: "Pathway Academy",
                  type: "COURSE",
                  costStatus: "FREE",
                  estimatedWeeks: 4,
                  isCompleted: false,
                  completedAt: null,
                  lastCheckedDate: "2026-09-12T00:00:00.000Z",
                },
              ],
            },
          ],
        },
      ],
      optionalPaidCourses: [],
    });
    jest.mocked(pathwayLearningApi.getTasks).mockResolvedValue({
      pathwayId: "pathway-1",
      stages: [
        {
          id: "stage-1",
          title: "Foundations",
          order: 1,
          progress: { completed: 0, total: 1, percentage: 0 },
          quiz: { status: "NOT_TAKEN" },
          steps: [
            {
              id: "step-1",
              title: "Learn data basics",
              order: 1,
              status: "NOT_STARTED",
              completedAt: null,
              tasks: [
                {
                  id: "task-1",
                  title: "Analyze a small dataset",
                  goal: "Summarize key findings.",
                  estimatedWeeks: 1,
                  isCompleted: false,
                  completedAt: null,
                  checklistChecked: 0,
                  checklistTotal: 2,
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("shows an explore CTA and avoids pathway requests when there is no active pathway", () => {
    jest.mocked(useActivePathway).mockReturnValue({
      activePathway: {
        career: null,
        pathway: null,
        progress: null,
        steps: [],
      },
      data: {
        career: null,
        pathway: null,
        progress: null,
        steps: [],
      },
      status: "success",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: false,
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
      retry: jest.fn(),
    });

    const screen = render(<PathwayHubScreen navigation={{ navigate: jest.fn() } as never} />);

    expect(screen.getByText("Your pathway starts here")).toBeTruthy();
    expect(screen.getByText("Explore careers")).toBeTruthy();
    expect(dashboardApi.getPathwayDetails).not.toHaveBeenCalled();
    expect(pathwayLearningApi.getResources).not.toHaveBeenCalled();
    expect(pathwayLearningApi.getTasks).not.toHaveBeenCalled();
  });

  it("handles nullable stage progress and an assessment with no skills", async () => {
    jest.mocked(dashboardApi.getPathwayDetails).mockResolvedValue({
      ...pathway,
      career: { ...pathway.career, description: "" },
      stages: [
        {
          ...pathway.stages[0],
          progress: null,
          quiz: null,
          steps: [
            {
              ...pathway.stages[0].steps[0],
              status: null,
              expectedActivity: null,
            },
          ],
        },
      ],
    });

    const screen = render(<PathwayHubScreen navigation={{ navigate: jest.fn() } as never} />);

    await waitFor(() => expect(screen.getByText("Progress unavailable")).toBeTruthy());
    jest.mocked(skillsAssessmentApi.getAssessment).mockResolvedValue({
      careerId: "career-1",
      pathwayId: "pathway-1",
      lastAssessedAt: null,
      stages: [],
    });
    fireEvent.press(screen.getByText("Skill Check"));
    await waitFor(() => expect(screen.getByText("No skills to assess")).toBeTruthy());
  });

  it("shows active pathway resources and completes the skill assessment flow", async () => {
    const navigation = { navigate: jest.fn() };
    const screen = render(<PathwayHubScreen navigation={navigation as never} />);

    await waitFor(() => expect(screen.getByText("SQL for beginners")).toBeTruthy());
    expect(screen.getByText("Data Analyst")).toBeTruthy();

    jest.mocked(skillsAssessmentApi.getAssessment).mockResolvedValue({
      careerId: "career-1",
      pathwayId: "pathway-1",
      lastAssessedAt: null,
      stages: [
        {
          stageId: "stage-1",
          stageTitle: "Foundations",
          stageOrder: 1,
          skills: [
            {
              skillId: "skill-1",
              skillName: "SQL",
              status: "DONT_HAVE",
              rating: null,
              assessedAt: null,
            },
          ],
        },
      ],
    });
    jest.mocked(skillsAssessmentApi.saveAssessment).mockResolvedValue({
      updated: 1,
      allGapsClosed: false,
      startStepId: "step-1",
      startStepTitle: "Learn data basics",
      startStepDescription: "Build core data skills.",
      stats: { have: 1, dontHave: 0, notSure: 0 },
      gaps: [],
    });
    fireEvent.press(screen.getByText("Skill Check"));

    await waitFor(() => expect(screen.getByText("SQL")).toBeTruthy());
    fireEvent.press(screen.getByText("Have"));
    fireEvent.press(screen.getByText("Save assessment"));

    await waitFor(() => expect(screen.getByText("Your skill assessment")).toBeTruthy());
    expect(skillsAssessmentApi.saveAssessment).toHaveBeenCalledWith([
      { skillId: "skill-1", status: "HAVE", rating: 0 },
    ]);
    fireEvent.press(screen.getByText("Open suggested step"));
    expect(navigation.navigate).toHaveBeenCalledWith("LearningStep", { stepId: "step-1" });
  });

  it("shows practice task details and lets the user update its checklist", async () => {
    jest.mocked(pathwayLearningApi.getTask).mockResolvedValue({
      id: "task-1",
      title: "Analyze a small dataset",
      goal: "Summarize key findings.",
      estimatedWeeks: 1,
      isCompleted: false,
      completedAt: null,
      checklistChecked: 0,
      checklistTotal: 1,
      stepId: "step-1",
      whatToMake: ["A short report"],
      hints: ["Look for patterns"],
      checklist: [
        {
          id: "item-1",
          text: "Check missing values",
          isChecked: false,
          checkedAt: null,
        },
      ],
      helpfulLinks: [],
    });
    jest.mocked(pathwayLearningApi.setTaskChecklistItem).mockResolvedValue(undefined);
    const screen = render(<PathwayHubScreen navigation={{ navigate: jest.fn() } as never} />);

    await waitFor(() => expect(screen.getByText("Foundations")).toBeTruthy());
    fireEvent.press(screen.getByText("Practice Tasks"));
    await waitFor(() => expect(screen.getByText("Analyze a small dataset")).toBeTruthy());
    fireEvent.press(screen.getByText("Task details"));
    await waitFor(() => expect(screen.getByText("Check missing values")).toBeTruthy());
    fireEvent.press(screen.getByText("Check missing values"));

    await waitFor(() =>
      expect(pathwayLearningApi.setTaskChecklistItem).toHaveBeenCalledWith(
        "pathway-1",
        "task-1",
        "item-1",
        true,
      ),
    );
  });
});
