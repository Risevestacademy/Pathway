import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { PracticeTasksTab } from "../screens/PracticeTasksTab";
import { PracticeTaskBriefScreen } from "../screens/PracticeTaskBriefScreen";
import { usePathwayDetails, usePathwayProgress, usePathwayTasks } from "../hooks/useDashboardQueries";
import { pathwayLearningApi } from "../api/pathwayLearningApi";
import { updateProgressItem } from "../api/dashboardMutations";
import type { PathwayMetadataDto, PathwayProgressScreenDataDto, PathwayTaskDetailDto } from "../types";

jest.mock("../components/DashboardScreenFrame", () => ({ DashboardScreenFrame: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@app/assets/icons/arrow-down.svg", () => {
  const ReactMock = jest.requireActual<typeof import("react")>("react");
  const { View: MockView } = jest.requireActual<typeof import("react-native")>("react-native");
  return ({ style }: { style?: object }) =>
    ReactMock.createElement(MockView, { testID: "arrow-down-icon", style });
});
jest.mock("../navigation", () => ({ navigateToDashboardTab: jest.fn() }));
jest.mock("../hooks/useDashboardQueries", () => ({ usePathwayProgress: jest.fn(), usePathwayDetails: jest.fn(), usePathwayTasks: jest.fn(() => ({ data: null, status: "success", retry: jest.fn() })), getPathwayProgressSnapshot: jest.fn(() => null) }));
jest.mock("../api/pathwayLearningApi", () => ({ pathwayLearningApi: { getTask: jest.fn(), setTaskChecklistItemAndRead: jest.fn() } }));
jest.mock("../api/dashboardMutations", () => ({ updateProgressItem: jest.fn() }));

const progressHook = jest.mocked(usePathwayProgress);
const tasksHook = jest.mocked(usePathwayTasks);
const detailsHook = jest.mocked(usePathwayDetails);
const api = jest.mocked(pathwayLearningApi);
const complete = jest.mocked(updateProgressItem);
const navMock = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true };
const navigation = navMock as never;
const metadata: PathwayMetadataDto = { id: "path-1", career: { id: "career-1", title: "Designer", description: null, retired: false, stageCount: 1, stepCount: 1, resourceCount: 0 }, progress: { completed: 0, total: 1, percentage: 0, nextStepId: "step-1", selfReported: true }, stages: [{ id: "stage-1", title: "Foundations", order: 1, description: null, progress: null, quiz: { status: "NOT_TAKEN" }, steps: [{ id: "step-1", title: "Get comfortable in Figma", order: 1, status: "NOT_STARTED", description: null, skills: [], expectedActivity: null, careerReadiness: null, resources: [], tasks: [] }] }] };
const detail: PathwayTaskDetailDto = { id: "task-1", title: "Make a moodboard", goal: "Explore a visual direction", estimatedWeeks: 1, isCompleted: false, completedAt: null, checklistChecked: 0, checklistTotal: 2, stepId: "step-1", whatToMake: ["A board", "Three directions"], hints: ["Keep it simple"], checklist: [{ id: "item-1", text: "Collect references", isChecked: false, checkedAt: null }, { id: "item-2", text: "Choose a palette", isChecked: false, checkedAt: null }], helpfulLinks: [{ id: "resource-1", title: "Color basics", provider: "Example", type: "ARTICLE", costStatus: "FREE", url: "https://example.com" }] };
function data(): PathwayProgressScreenDataDto { return { progress: { pathwayId: "path-1", progress: { completed: 0, total: 1, percentage: 0, selfReported: true }, stages: [], completedSteps: [], nextStep: null }, resources: { pathwayId: "path-1", stages: [], optionalPaidCourses: [] }, tasks: { pathwayId: "path-1", stages: [{ id: "stage-1", title: "Foundations", order: 1, progress: { completed: 0, total: 1, percentage: 0 }, quiz: null, steps: [{ id: "step-1", title: "Get comfortable in Figma", order: 1, status: "NOT_STARTED", completedAt: null, tasks: [{ id: "task-1", title: "Make a moodboard", goal: "Explore a visual direction", estimatedWeeks: 1, isCompleted: false, completedAt: null, checklistChecked: 0, checklistTotal: 2 }] }] }] } }; }
const q = (value: PathwayProgressScreenDataDto["progress"] | null, status: "loading" | "success" | "error" = "success") => ({ data: value, status, retry: jest.fn(), errorMessage: "offline" }) as never;
const tabProps = (query = q(data().progress)) => ({ pathwayId: "path-1", careerTitle: "Designer", pathway: metadata, query, navigation });
const route = { params: { pathwayId: "path-1", taskId: "task-1", stageTitle: "Foundations", stepTitle: "Get comfortable in Figma", stepOrder: 1, careerTitle: "Designer" } } as never;
const setupDetail = () => { progressHook.mockReturnValue(q(data().progress)); tasksHook.mockReturnValue({ data: data().tasks, status: "success", retry: jest.fn() } as never); detailsHook.mockReturnValue({ data: metadata, status: "success" } as never); api.getTask.mockResolvedValue(detail); complete.mockResolvedValue(true); };

describe("Practicals and task brief", () => {
  beforeEach(() => { jest.clearAllMocks(); setupDetail(); });

  it("renders loading, retryable error, empty, and success task-tab states", () => {
    tasksHook.mockReturnValue({ data: null, status: "loading", retry: jest.fn() } as never);
    const loading = render(<PracticeTasksTab {...tabProps(q(data().progress, "loading"))} />);
    expect(screen.getByTestId("practice-tasks-loading")).toBeTruthy(); loading.unmount();
    const retry = jest.fn();
    tasksHook.mockReturnValue({ data: null, status: "error", errorMessage: "offline", retry } as never);
    render(<PracticeTasksTab {...tabProps(q(data().progress, "error"))} />);
    fireEvent.press(screen.getByRole("button", { name: "Try again" })); expect(retry).toHaveBeenCalled();
    tasksHook.mockReturnValue({ data: { pathwayId: "path-1", stages: [] }, status: "success", retry: jest.fn() } as never);
    render(<PracticeTasksTab {...tabProps(q(data().progress))} />);
    expect(screen.getByText("No practicals yet")).toBeTruthy();
    tasksHook.mockReturnValue({ data: data().tasks, status: "success", retry: jest.fn() } as never);
    render(<PracticeTasksTab {...tabProps(q(data().progress))} />);
    expect(screen.getByText("Each task is a brief you can follow alone. Tick a task when you decide it is done. It is your own record.")).toBeTruthy();
    expect(screen.getByText("Make a moodboard")).toBeTruthy();
  });

  it("expands summary and opens the task brief with contextual route params", () => {
    tasksHook.mockReturnValue({ data: data().tasks, status: "success", retry: jest.fn() } as never);
    render(<PracticeTasksTab {...tabProps(q(data().progress))} />);
    const expandButton = screen.getByRole("button", { name: "Expand Make a moodboard" });
    expect(screen.getByTestId("arrow-down-icon").props.style).toBeUndefined();
    fireEvent.press(expandButton);
    expect(screen.getByTestId("arrow-down-icon").props.style).toEqual({
      transform: [{ rotate: "180deg" }],
    });
    expect(screen.getByText("Explore a visual direction")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "View brief" }));
    expect(navMock.navigate).toHaveBeenCalledWith("PracticeTaskDetail", expect.objectContaining({ taskId: "task-1", stepOrder: 1 }));
  });

  it("renders brief loading, retryable error, and success sections with accordions", async () => {
    api.getTask.mockImplementation(() => new Promise(() => undefined));
    const loading = render(<PracticeTaskBriefScreen navigation={navigation} route={route} />);
    expect(screen.getByTestId("task-brief-loading")).toBeTruthy(); loading.unmount();
    api.getTask.mockRejectedValueOnce(new Error("offline"));
    render(<PracticeTaskBriefScreen navigation={navigation} route={route} />);
    expect(await screen.findByText("Task brief unavailable")).toBeTruthy();
    api.getTask.mockResolvedValue(detail);
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Make a moodboard")).toBeTruthy();
    expect(screen.getByText("1.  A board")).toBeTruthy();
    expect(screen.getByText("We do not collect or mark your work. You decide when it is done.")).toBeTruthy();
    fireEvent.press(screen.getByText("Hints")); expect(screen.getByText("1.  Keep it simple")).toBeTruthy();
    fireEvent.press(screen.getByText("Helpful links"));
    fireEvent.press(screen.getByRole("button", { name: "View details" }));
    expect(navMock.navigate).toHaveBeenCalledWith("ResourceDetail", expect.objectContaining({ resourceId: "resource-1", stepId: "step-1" }));
  });

  it("optimistically checks a checklist item, rolls back failures, and serializes duplicate taps", async () => {
    let rejectWrite: ((error: Error) => void) | undefined;
    api.setTaskChecklistItemAndRead.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectWrite = reject; }));
    render(<PracticeTaskBriefScreen navigation={navigation} route={route} />);
    await screen.findByText("Make a moodboard");
    const item = screen.getByRole("checkbox", { name: "Collect references" });
    fireEvent.press(item); fireEvent.press(item);
    expect(api.setTaskChecklistItemAndRead).toHaveBeenCalledTimes(1);
    expect(item.props.accessibilityState.checked).toBe(true);
    rejectWrite?.(new Error("offline"));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Collect references" }).props.accessibilityState.checked).toBe(false));
    expect(screen.getByText("Not saved. Try again.")).toBeTruthy();
  });

  it("does not auto-complete the task when all checklist items are checked", async () => {
    api.setTaskChecklistItemAndRead.mockImplementation(async (_path, _task, itemId, checked) => ({ itemId, taskId: "task-1", checked, checkedAt: checked ? "2026-10-24T10:30:00.000Z" : null, checklistChecked: 2, checklistTotal: 2 }));
    render(<PracticeTaskBriefScreen navigation={navigation} route={route} />);
    await screen.findByText("Make a moodboard");
    fireEvent.press(screen.getByRole("checkbox", { name: "Collect references" }));
    fireEvent.press(screen.getByRole("checkbox", { name: "Choose a palette" }));
    await waitFor(() => expect(api.setTaskChecklistItemAndRead).toHaveBeenCalledTimes(2));
    expect(complete).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Mark task as done" })).toBeTruthy();
  });

  it("keeps checklist state correct when independent writes return out of order", async () => {
    const resolveWrites: Array<(value: { itemId: string; taskId: string; checked: boolean; checkedAt: string; checklistChecked: number; checklistTotal: number }) => void> = [];
    api.setTaskChecklistItemAndRead.mockImplementation((_path, _task, itemId, checked) => new Promise((resolve) => resolveWrites.push((value) => resolve(value))));
    render(<PracticeTaskBriefScreen navigation={navigation} route={route} />);
    await screen.findByText("Make a moodboard");
    fireEvent.press(screen.getByRole("checkbox", { name: "Collect references" }));
    fireEvent.press(screen.getByRole("checkbox", { name: "Choose a palette" }));
    await waitFor(() => expect(resolveWrites).toHaveLength(2));
    resolveWrites[1]({ itemId: "item-2", taskId: "task-1", checked: true, checkedAt: "2026-10-24T10:31:00.000Z", checklistChecked: 2, checklistTotal: 2 });
    resolveWrites[0]({ itemId: "item-1", taskId: "task-1", checked: true, checkedAt: "2026-10-24T10:30:00.000Z", checklistChecked: 1, checklistTotal: 2 });
    await waitFor(() => {
      expect(screen.getByRole("checkbox", { name: "Collect references" }).props.accessibilityState.checked).toBe(true);
      expect(screen.getByRole("checkbox", { name: "Choose a palette" }).props.accessibilityState.checked).toBe(true);
    });
    expect(complete).not.toHaveBeenCalled();
  });

  it("keeps task completion on its separate optimistic completion mutation", async () => {
    render(<PracticeTaskBriefScreen navigation={navigation} route={route} />);
    await screen.findByText("Make a moodboard");
    fireEvent.press(screen.getByRole("button", { name: "Mark task as done" }));
    await waitFor(() => expect(complete).toHaveBeenCalledWith("path-1", metadata, "task", "task-1", true, undefined, { completed: false, completedAt: null }));
  });
});
