import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useAuth } from "@features/auth/context/AuthContext";
import { usePathwayResources, usePathwayTasks, useSavedPathways } from "../hooks/useDashboardQueries";
import { activatePathway, updateProgressItem } from "../api/dashboardMutations";
import { dashboardApi } from "../api/dashboardApi";
import { PathwayOverviewTab } from "../screens/PathwayOverviewTab";
import { PathwayProgressTab } from "../screens/PathwayProgressTab";
import type { PathwayMetadataDto, PathwayProgressScreenDataDto } from "../types";

jest.mock("@features/auth/context/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../hooks/useDashboardQueries", () => ({ useSavedPathways: jest.fn(), usePathwayResources: jest.fn(() => ({ data: null, status: "success", retry: jest.fn() })), usePathwayTasks: jest.fn(() => ({ data: null, status: "success", retry: jest.fn() })) }));
jest.mock("../api/dashboardMutations", () => ({
  activatePathway: jest.fn(),
  updateProgressItem: jest.fn(),
}));
jest.mock("../api/dashboardApi", () => ({ dashboardApi: { getActivePathway: jest.fn() } }));

const mockAuth = jest.mocked(useAuth);
const mockSaved = jest.mocked(useSavedPathways);
const mockResources = jest.mocked(usePathwayResources);
const mockTasks = jest.mocked(usePathwayTasks);
const mockUpdate = jest.mocked(updateProgressItem);
const mockActivate = jest.mocked(activatePathway);
const mockGetActive = jest.mocked(dashboardApi.getActivePathway);

const metadata: PathwayMetadataDto = {
  id: "path-1",
  career: { id: "career-1", title: "Designer", description: null, retired: false, stageCount: 1, stepCount: 2, resourceCount: 1 },
  progress: { completed: 1, total: 2, percentage: 50, nextStepId: "step-2", selfReported: true },
  stages: [{
    id: "stage-1", title: "Foundations", order: 1, description: "Learn the basics.",
    progress: { completed: 1, total: 2, percentage: 50 }, quiz: { status: "TAKEN" },
    steps: [
      { id: "step-1", title: "Learn design", order: 1, status: "COMPLETED", description: null, skills: [], expectedActivity: null, careerReadiness: null, resources: [], tasks: [] },
      { id: "step-2", title: "Build a prototype", order: 2, status: "NOT_STARTED", description: null, skills: [], expectedActivity: null, careerReadiness: null, resources: [{ id: "resource-1", title: "Intro course", url: null, type: "COURSE", costStatus: "FREE", estimatedWeeks: 1, provider: "Example" }], tasks: [] },
    ],
  }],
};

const progressData: PathwayProgressScreenDataDto = {
  progress: {
    pathwayId: "path-1",
    progress: { completed: 1, total: 2, percentage: 50, selfReported: true },
    stages: [{ id: "stage-1", title: "Foundations", order: 1, progress: { completed: 1, total: 2, percentage: 50 }, quiz: { status: "TAKEN", score: { correct: 3, total: 5 } } }],
    completedSteps: [{ id: "step-1", title: "Learn design", order: 1, stage: { id: "stage-1", title: "Foundations", order: 1 }, completedAt: "2026-10-24T10:30:00.000Z" }],
    nextStep: { id: "step-2", title: "Build a prototype", order: 2, stage: { id: "stage-1", title: "Foundations", order: 1 } },
  },
  resources: { pathwayId: "path-1", stages: [], optionalPaidCourses: [] },
  tasks: { pathwayId: "path-1", stages: [] },
};

function progressQuery(data: PathwayProgressScreenDataDto = progressData) {
  return { data: data.progress, status: "success" as const, retry: jest.fn(), errorMessage: null } as never;
}

describe("Pathway overview and progress tabs", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockReturnValue({ state: { status: "authenticated", user: { id: "user-1" } } } as never);
    mockSaved.mockReturnValue({ status: "success", pathways: [], retry: jest.fn() } as never);
    mockResources.mockReturnValue({ data: progressData.resources, status: "success", retry: jest.fn() } as never);
    mockTasks.mockReturnValue({ data: progressData.tasks, status: "success", retry: jest.fn() } as never);
  });

  it("renders the in-progress overview, stage states, score and disclosure", () => {
    const openStep = jest.fn();
    render(<PathwayOverviewTab pathway={metadata} progressQuery={progressQuery()} onOpenStep={openStep} onShowProgress={jest.fn()} />);
    expect(screen.getByText("Up next")).toBeTruthy();
    expect(screen.getByText("Step 2 · Build a prototype")).toBeTruthy();
    expect(screen.getByText("Continue step 2")).toBeTruthy();
    expect(screen.getByText("In Progress")).toBeTruthy();
    expect(screen.getByText("Quiz 3 of 5")).toBeTruthy();
    expect(screen.getByText("Overall progress")).toBeTruthy();
    expect(screen.getByText("Self-reported")).toBeTruthy();
    expect(screen.getByText("Progress counts the steps you mark complete. We do not check that you finished them.")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Continue step 2" }));
    expect(openStep).toHaveBeenCalledWith("step-2");
  });

  it("renders loading and retryable error states for both tabs", () => {
    const retry = jest.fn();
    const loading = { data: null, status: "loading" as const, fetchStatus: "idle" as const, isPending: true, isFetching: false, isError: false, errorMessage: null, errorStatus: null, updatedAt: null, retry };
    const overviewLoading = render(<PathwayOverviewTab pathway={metadata} progressQuery={loading} onOpenStep={jest.fn()} onShowProgress={jest.fn()} />);
    expect(screen.getByTestId("overview-loading")).toBeTruthy();
    overviewLoading.unmount();
    render(<PathwayOverviewTab pathway={metadata} progressQuery={{ data: null, status: "error", errorMessage: "offline", retry } as never} onOpenStep={jest.fn()} onShowProgress={jest.fn()} />);
    expect(screen.getByText("We couldn't load your roadmap")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
  });

  it("uses Start step 1 for a new pathway and displays all-done completion state", () => {
    const empty = { ...progressData, progress: { ...progressData.progress, progress: { ...progressData.progress.progress, completed: 0, percentage: 0 }, completedSteps: [], nextStep: { ...progressData.progress.nextStep!, id: "step-1", title: "Learn design", order: 1 } } };
    const startView = render(<PathwayOverviewTab pathway={metadata} progressQuery={progressQuery(empty)} onOpenStep={jest.fn()} onShowProgress={jest.fn()} />);
    expect(screen.getByText("Start step 1")).toBeTruthy();
    startView.unmount();

    const onShowProgress = jest.fn();
    const allDone = { ...progressData, progress: { ...progressData.progress, progress: { ...progressData.progress.progress, completed: 2, percentage: 100 }, completedSteps: [
      ...progressData.progress.completedSteps,
      { id: "step-2", title: "Build a prototype", order: 2, stage: { id: "stage-1", title: "Foundations", order: 1 }, completedAt: null },
    ], nextStep: null } };
    render(<PathwayOverviewTab pathway={metadata} progressQuery={progressQuery(allDone)} onOpenStep={jest.fn()} onShowProgress={onShowProgress} />);
    expect(screen.getByText("You finished your pathway")).toBeTruthy();
    expect(screen.getByText("You marked all 2 steps complete. This is your own record, not a certificate.")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "See your progress" }));
    expect(onShowProgress).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Up next")).toBeNull();
  });

  it("renders Done, In Progress, and Not started stage badges", () => {
    const multiStagePathway = {
      ...metadata,
      stages: [
        ...metadata.stages,
        { ...metadata.stages[0], id: "stage-done", title: "Completed stage", progress: { completed: 2, total: 2, percentage: 100 }, steps: [] },
        { ...metadata.stages[0], id: "stage-new", title: "New stage", progress: { completed: 0, total: 3, percentage: 0 }, steps: [] },
      ],
    };
    const multiStageProgress = {
      ...progressData,
      progress: {
        ...progressData.progress,
        stages: [
          ...progressData.progress.stages,
          { id: "stage-done", title: "Completed stage", order: 2, progress: { completed: 2, total: 2, percentage: 100 }, quiz: null },
          { id: "stage-new", title: "New stage", order: 3, progress: { completed: 0, total: 3, percentage: 0 }, quiz: null },
        ],
      },
    };
    render(<PathwayOverviewTab pathway={multiStagePathway} progressQuery={progressQuery(multiStageProgress)} onOpenStep={jest.fn()} onShowProgress={jest.fn()} />);
    expect(screen.getByText("Done")).toBeTruthy();
    expect(screen.getByText("In Progress")).toBeTruthy();
    expect(screen.getByText("Not started")).toBeTruthy();
  });

  it("shows the Progress empty state and allows switching completed categories", () => {
    const empty = { ...progressData, progress: { ...progressData.progress, progress: { ...progressData.progress.progress, completed: 0 }, completedSteps: [], nextStep: { ...progressData.progress.nextStep!, id: "step-1", title: "Learn design", order: 1 } } };
    render(<PathwayProgressTab pathway={metadata} pathwayId="path-1" query={progressQuery(empty)} onOpenStep={jest.fn()} onSwitchPathway={jest.fn()} />);
    expect(screen.getByText("Nothing completed yet")).toBeTruthy();
    expect(screen.getByText("Start step 1")).toBeTruthy();
    fireEvent.press(screen.getByRole("tab", { name: "Resources" }));
    expect(screen.getByRole("tab", { name: "Resources" }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText("Nothing completed yet")).toBeTruthy();
  });

  it("renders loading and retryable error states for Progress", () => {
    const retry = jest.fn();
    const loading = { data: null, status: "loading" as const, fetchStatus: "idle" as const, isPending: true, isFetching: false, isError: false, errorMessage: null, errorStatus: null, updatedAt: null, retry };
    const progressLoading = render(<PathwayProgressTab pathway={metadata} pathwayId="path-1" query={loading} onOpenStep={jest.fn()} onSwitchPathway={jest.fn()} />);
    expect(screen.getByTestId("progress-loading")).toBeTruthy();
    progressLoading.unmount();
    render(<PathwayProgressTab pathway={metadata} pathwayId="path-1" query={{ data: null, status: "error", errorMessage: "offline", retry } as never} onOpenStep={jest.fn()} onSwitchPathway={jest.fn()} />);
    expect(screen.getByText("We couldn't load your progress")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
  });

  it("renders save-failed banner, retry and inline error after an optimistic Undo fails", async () => {
    mockUpdate.mockRejectedValueOnce(new Error("offline"));
    render(<PathwayProgressTab pathway={metadata} pathwayId="path-1" query={progressQuery()} onOpenStep={jest.fn()} onSwitchPathway={jest.fn()} />);
    fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByText("Could not save your change")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Retry saving your change" })).toBeTruthy();
    expect(screen.getByText("Not saved. Try again above.")).toBeTruthy();
    expect(mockUpdate).toHaveBeenCalledWith("path-1", metadata, "step", "step-1", false);
  });

  it("shows earlier-pathway history and calls Switch back through the active-pathway mutation", async () => {
    mockSaved.mockReturnValue({ status: "success", pathways: [{ career: { id: "career-old", slug: "analyst", title: "Data Analyst", retired: false }, isActive: false, progress: { completed: 3, total: 15, percentage: 20 } }], retry: jest.fn() } as never);
    mockActivate.mockResolvedValue(undefined);
    mockGetActive.mockResolvedValue({ career: { id: "career-old", title: "Data Analyst" }, pathway: { id: "path-old" } } as never);
    const onSwitchPathway = jest.fn();
    render(<PathwayProgressTab pathway={metadata} pathwayId="path-1" query={progressQuery()} onOpenStep={jest.fn()} onSwitchPathway={onSwitchPathway} />);
    expect(screen.getByText("Earlier pathways")).toBeTruthy();
    expect(screen.getByText("You switched away from these. Your progress on each is kept, so switching back picks up where you left off.")).toBeTruthy();
    expect(screen.getByText("Paused")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Switch back" }));
    await waitFor(() => expect(onSwitchPathway).toHaveBeenCalledWith("path-old", "Data Analyst"));
    expect(mockActivate).toHaveBeenCalledWith("user-1", "career-old");
  });
});
