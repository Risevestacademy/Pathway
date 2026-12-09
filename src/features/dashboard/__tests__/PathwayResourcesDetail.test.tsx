import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { PathwayResourcesTab } from "../screens/PathwayResourcesTab";
import { ResourceDetailScreen, isSafeResourceUrl } from "../screens/ResourceDetailScreen";
import { pathwayLearningApi } from "../api/pathwayLearningApi";
import { updateProgressItem } from "../api/dashboardMutations";
import { usePathwayDetails, usePathwayResources } from "../hooks/useDashboardQueries";
import type { PathwayMetadataDto, PathwayProgressResponseDto, PathwayProgressScreenDataDto } from "../types";

jest.mock("../components/DashboardScreenFrame", () => ({ DashboardScreenFrame: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("../navigation", () => ({ navigateToDashboardTab: jest.fn() }));
jest.mock("../hooks/useDashboardQueries", () => ({ usePathwayProgress: jest.fn(() => ({ data: null, status: "success", retry: jest.fn() })), usePathwayResources: jest.fn(() => ({ data: null, status: "success", retry: jest.fn() })), usePathwayTasks: jest.fn(() => ({ data: null, status: "success", retry: jest.fn() })), getPathwayProgressSnapshot: jest.fn(() => null), usePathwayDetails: jest.fn(() => ({ data: null, status: "success", retry: jest.fn() })) }));
jest.mock("../api/dashboardMutations", () => ({ updateProgressItem: jest.fn() }));
jest.mock("../api/pathwayLearningApi", () => ({ pathwayLearningApi: { getResource: jest.fn(), getTask: jest.fn() } }));

const update = jest.mocked(updateProgressItem);
const learningApi = jest.mocked(pathwayLearningApi);
const mockPathwayDetails = jest.mocked(usePathwayDetails);
const mockResourcesQuery = jest.mocked(usePathwayResources);
const navigationMock = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true };
const navigation = navigationMock as never;

const metadata: PathwayMetadataDto = {
  id: "path-1", career: { id: "career-1", title: "Designer", description: null, retired: false, stageCount: 1, stepCount: 1, resourceCount: 1 },
  progress: { completed: 0, total: 2, percentage: 0, nextStepId: "step-1", selfReported: true },
  stages: [{ id: "stage-1", title: "Foundations", order: 1, description: null, progress: { completed: 0, total: 2, percentage: 0 }, quiz: { status: "NOT_TAKEN" }, steps: [{ id: "step-1", title: "Learn basics", order: 1, status: "NOT_STARTED", description: null, skills: [], expectedActivity: null, careerReadiness: null, resources: [{ id: "resource-1", title: "Basics article", url: "https://example.com", type: "ARTICLE", costStatus: "FREE", estimatedWeeks: 1, provider: "Example" }], tasks: [] }, { id: "step-2", title: "Design practice", order: 2, status: "NOT_STARTED", description: null, skills: [], expectedActivity: null, careerReadiness: null, resources: [], tasks: [] }] }],
};

function makeData(overrides: Partial<PathwayProgressScreenDataDto> = {}): PathwayProgressScreenDataDto {
  return {
    progress: { pathwayId: "path-1", progress: { completed: 0, total: 2, percentage: 0, selfReported: true }, stages: [{ id: "stage-1", title: "Foundations", order: 1, progress: { completed: 0, total: 2, percentage: 0 }, quiz: { status: "NOT_TAKEN" } }], completedSteps: [], nextStep: { id: "step-1", title: "Learn basics", order: 1, stage: { id: "stage-1", title: "Foundations", order: 1 } } },
    resources: { pathwayId: "path-1", stages: [{ id: "stage-1", title: "Foundations", order: 1, progress: { completed: 0, total: 1, percentage: 0 }, quiz: { status: "NOT_TAKEN" }, steps: [{ id: "step-1", title: "Learn basics", order: 1, status: "NOT_STARTED", completedAt: null, resources: [{ id: "resource-1", title: "Basics article", provider: "Example", type: "ARTICLE", costStatus: "FREE", estimatedWeeks: 1, isCompleted: false, completedAt: null, lastCheckedDate: "2026-09-12T00:00:00.000Z" }] }] }], optionalPaidCourses: [] },
    tasks: { pathwayId: "path-1", stages: [{ id: "stage-1", title: "Foundations", order: 1, progress: { completed: 0, total: 1, percentage: 0 }, quiz: { status: "NOT_TAKEN" }, steps: [{ id: "step-1", title: "Learn basics", order: 1, status: "NOT_STARTED", completedAt: null, tasks: [{ id: "task-1", title: "Practice", goal: "Make a design", estimatedWeeks: 1, isCompleted: false, completedAt: null, checklistChecked: 0, checklistTotal: 1 }] }] }] },
    ...overrides,
  };
}
const query = (data: PathwayProgressResponseDto | null, status: "loading" | "success" | "error" = "success") => ({ data, status, retry: jest.fn(), errorMessage: "offline" }) as never;
const resourceProps = (q = query(makeData().progress)) => ({ pathwayId: "path-1", careerTitle: "Designer", pathway: metadata, query: q, navigation });

describe("pathway resources and resource detail", () => {
  beforeEach(() => { jest.clearAllMocks(); update.mockResolvedValue(true); mockResourcesQuery.mockReturnValue({ data: makeData().resources, status: "success", retry: jest.fn() } as never); mockPathwayDetails.mockReturnValue({ data: null, status: "success" } as never); });

  it("covers loading, retryable error, empty and success resource states", () => {
    mockResourcesQuery.mockReturnValue({ data: null, status: "loading", retry: jest.fn() } as never);
    const loading = render(<PathwayResourcesTab {...resourceProps(query(makeData().progress, "loading"))} />);
    expect(screen.getByTestId("resources-loading")).toBeTruthy();
    loading.unmount();
    const retry = jest.fn();
    mockResourcesQuery.mockReturnValue({ data: null, status: "error", errorMessage: "offline", errorStatus: 404, debugErrorMessage: "Request failed", retry } as never);
    render(<PathwayResourcesTab {...resourceProps()} />);
    if (__DEV__) expect(screen.getByTestId("resources-dev-error").props.children).toContain("Status: 404");
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
    mockResourcesQuery.mockReturnValue({ data: { pathwayId: "path-1", stages: [], optionalPaidCourses: [] }, status: "success", retry: jest.fn() } as never);
    render(<PathwayResourcesTab {...resourceProps()} />);
    expect(screen.getByText("No resources yet")).toBeTruthy();
    mockResourcesQuery.mockReturnValue({ data: makeData().resources, status: "success", retry: jest.fn() } as never);
    render(<PathwayResourcesTab {...resourceProps()} />);
    expect(screen.getAllByText("Foundations").length).toBeGreaterThan(0);
    expect(screen.getByText(/Checked.*Sep 11, 2026/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "View details" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Take quiz" })).toBeTruthy();
  });

  it("passes the selected stage to the quiz entry callback", () => {
    const onShowQuiz = jest.fn();
    render(<PathwayResourcesTab {...resourceProps()} onShowQuiz={onShowQuiz} />);
    fireEvent.press(screen.getByRole("button", { name: "Take quiz" }));
    expect(onShowQuiz).toHaveBeenCalledWith("stage-1", "Foundations");
  });

  it("hides nullable duration and last-checked values on the resources tab", () => {
    const data = makeData();
    const resource = {
      ...data.resources.stages[0].steps[0].resources[0],
      estimatedWeeks: null,
      lastCheckedDate: null,
    };
    const resources = {
      ...data.resources,
      stages: [{
        ...data.resources.stages[0],
        steps: [{
          ...data.resources.stages[0].steps[0],
          resources: [resource],
        }],
      }],
    };
    mockResourcesQuery.mockReturnValue({ data: resources, status: "success", retry: jest.fn() } as never);

    render(<PathwayResourcesTab {...resourceProps()} />);

    expect(screen.queryByText(/weeks?/i)).toBeNull();
    expect(screen.queryByText(/checked/i)).toBeNull();
  });

  it("shows optional paid suggestions and navigates to Opportunities", () => {
    const data = makeData({ resources: { ...makeData().resources, optionalPaidCourses: [{ id: "paid-1", title: "Advanced design", provider: "Example Academy", type: "COURSE", costStatus: "PAID", estimatedWeeks: 4, isCompleted: false, completedAt: null, lastCheckedDate: "2026-09-12T00:00:00.000Z" }] } });
    mockResourcesQuery.mockReturnValue({ data: data.resources, status: "success", retry: jest.fn() } as never);
    render(<PathwayResourcesTab {...resourceProps()} />);
    expect(screen.getByText("Optional: paid courses to go further")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "See courses in Opportunities" }));
    expect(navigationMock.navigate).toHaveBeenCalledWith("Opportunities");
  });

  it("shows save failure and retries with the same desired completion state", async () => {
    update.mockRejectedValueOnce(new Error("offline"));
    render(<PathwayResourcesTab {...resourceProps()} />);
    fireEvent.press(screen.getByRole("checkbox", { name: "I have done Basics article" }));
    expect(await screen.findByText("Could not save your change")).toBeTruthy();
    update.mockResolvedValue(true);
    fireEvent.press(screen.getByRole("button", { name: "Retry failed resource save" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(3));
    expect(update.mock.calls[1]).toEqual(["path-1", metadata, "resource", "resource-1", true]);
  });

  it("writes resource then step in order and opens the completion sheet for the final resource", async () => {
    render(<PathwayResourcesTab {...resourceProps()} />);
    fireEvent.press(screen.getByRole("checkbox", { name: "I have done Basics article" }));
    await waitFor(() => expect(screen.getByText(/Step 1 complete/)).toBeTruthy());
    expect(update.mock.calls.map((call) => [call[2], call[3], call[4]])).toEqual([["resource", "resource-1", true], ["step", "step-1", true]]);
    expect(screen.getByText(/Resource: Basics article/)).toBeTruthy();
    expect(screen.getByText(/Practical: not ticked/)).toBeTruthy();
    expect(screen.getByText("1 of 2 steps complete")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next Step: Design practice" })).toBeTruthy();
  });

  it("rolls back the resource when completing its step fails", async () => {
    update.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error("step failed")).mockResolvedValueOnce(true);
    render(<PathwayResourcesTab {...resourceProps()} />);
    fireEvent.press(screen.getByRole("checkbox", { name: "I have done Basics article" }));
    await waitFor(() => expect(screen.getByText("Could not save your change")).toBeTruthy());
    expect(update.mock.calls.map((call) => [call[2], call[3], call[4]])).toEqual([["resource", "resource-1", true], ["step", "step-1", true], ["resource", "resource-1", false]]);
    expect(screen.queryByText(/Step 1 complete/)).toBeNull();
  });

  it("accepts only HTTPS URLs and opening an article never completes it", async () => {
    expect(isSafeResourceUrl("https://example.com/resource")).toBe(true);
    expect(isSafeResourceUrl("http://example.com/resource")).toBe(false);
    expect(isSafeResourceUrl("javascript:alert(1)")).toBe(false);
    mockPathwayDetails.mockReturnValue({ data: metadata, status: "success" } as never);
    learningApi.getResource.mockResolvedValue({ id: "resource-1", title: "Basics article", provider: "Example", type: "ARTICLE", costStatus: "FREE", estimatedWeeks: 1, isCompleted: false, completedAt: null, lastCheckedDate: "2026-09-12T00:00:00.000Z", description: "Learn the basics", outcomes: ["Understand design"], url: "https://example.com", usageNote: "Read the article", nextTask: null });
    const route = { params: { pathwayId: "path-1", resourceId: "resource-1", stepId: "step-1", stageTitle: "Foundations", stepTitle: "Learn basics", careerTitle: "Designer" } } as never;
    render(<ResourceDetailScreen navigation={navigation} route={route} />);
    expect(await screen.findByText("What it covers")).toBeTruthy();
    expect(screen.getByText(/Last checked.*Sep 11, 2026/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Open article" }));
    expect(update).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("After this you can"));
    expect(screen.getByText(/Understand design/)).toBeTruthy();
    fireEvent.press(screen.getByRole("link", { name: "Report a problem with this resource" }));
    expect(navigationMock.navigate).toHaveBeenCalledWith("Feedback", expect.objectContaining({ initialDescription: expect.stringContaining("Resource: Basics article") }));
  });

  it("hides nullable duration and last-checked values in resource details", async () => {
    mockPathwayDetails.mockReturnValue({ data: metadata, status: "success" } as never);
    learningApi.getResource.mockResolvedValue({
      id: "resource-1",
      title: "Basics article",
      provider: "Example",
      type: "ARTICLE",
      costStatus: "FREE",
      estimatedWeeks: null,
      isCompleted: false,
      completedAt: null,
      lastCheckedDate: null,
      description: null,
      outcomes: [],
      url: "https://example.com",
      usageNote: null,
      nextTask: null,
    });
    const route = { params: { pathwayId: "path-1", resourceId: "resource-1", stepId: "step-1", stageTitle: "Foundations", stepTitle: "Learn basics" } } as never;

    render(<ResourceDetailScreen navigation={navigation} route={route} />);

    expect(await screen.findByText("What it covers")).toBeTruthy();
    expect(screen.queryByText(/weeks?/i)).toBeNull();
    expect(screen.queryByText(/last checked/i)).toBeNull();
  });

  it("shows the withdrawn/unavailable variant with retry", async () => {
    learningApi.getResource.mockRejectedValue(new Error("withdrawn"));
    const route = { params: { pathwayId: "path-1", resourceId: "resource-1", stepId: "step-1", stageTitle: "Foundations", stepTitle: "Learn basics" } } as never;
    render(<ResourceDetailScreen navigation={navigation} route={route} />);
    expect(await screen.findByText(/may have been withdrawn/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(learningApi.getResource).toHaveBeenCalledTimes(2));
  });

  it("navigates to the task brief from the next-in-step card", async () => {
    const resource = { id: "resource-1", title: "Basics article", provider: "Example", type: "ARTICLE", costStatus: "FREE", estimatedWeeks: 1, isCompleted: false, completedAt: null, lastCheckedDate: "2026-09-12T00:00:00.000Z", description: "Learn", outcomes: [], url: "https://example.com", usageNote: null, nextTask: { id: "task-1", title: "Practice", goal: "Create a sample", estimatedWeeks: 1 } };
    learningApi.getResource.mockResolvedValue(resource);
    const route = { params: { pathwayId: "path-1", resourceId: "resource-1", stepId: "step-1", stageTitle: "Foundations", stepTitle: "Learn basics" } } as never;
    render(<ResourceDetailScreen navigation={navigation} route={route} />);
    fireEvent.press(await screen.findByRole("button", { name: "View brief" }));
    expect(navigationMock.navigate).toHaveBeenCalledWith("PracticeTaskDetail", expect.objectContaining({ taskId: "task-1", pathwayId: "path-1" }));
  });
});
