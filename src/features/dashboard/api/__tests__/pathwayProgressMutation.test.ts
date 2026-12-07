import { configureApiAuth } from "@shared/api/client";
import { clearDashboardQueryCache, getPathwayProgressSnapshot, refreshPathwayProgress } from "../../hooks/useDashboardQueries";
import { updateProgressItem } from "../dashboardMutations";
import { pathwayLearningApi } from "../pathwayLearningApi";
import type { PathwayMetadataDto, PathwayProgressScreenDataDto } from "../../types";

function response(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

const pathwayId = "pathway-1";
const stageRef = { id: "stage-1", title: "Foundations", order: 1 };
const metadata: PathwayMetadataDto = {
  id: pathwayId,
  career: { id: "career-1", title: "Designer", description: null, retired: false, stageCount: 1, stepCount: 2, resourceCount: 0 },
  progress: { completed: 0, total: 2, percentage: 0, nextStepId: "step-1", selfReported: true },
  stages: [{ id: "stage-1", title: "Foundations", order: 1, description: null, progress: { completed: 0, total: 2, percentage: 0 }, quiz: null, steps: [
    { id: "step-1", title: "Learn basics", order: 1, status: "NOT_STARTED", description: null, skills: [], expectedActivity: null, careerReadiness: null, resources: [], tasks: [] },
    { id: "step-2", title: "Build a page", order: 2, status: "NOT_STARTED", description: null, skills: [], expectedActivity: null, careerReadiness: null, resources: [], tasks: [] },
  ] }],
};

function progressResponse(completed: number): PathwayProgressScreenDataDto["progress"] {
  const isDone = completed > 0;
  return {
    pathwayId,
    progress: { completed, total: 2, percentage: completed * 50, selfReported: true },
    stages: [{ id: "stage-1", title: "Foundations", order: 1, progress: { completed, total: 2, percentage: completed * 50 }, quiz: null }],
    completedSteps: isDone ? [{ id: "step-1", title: "Learn basics", order: 1, stage: stageRef, completedAt: "2026-10-24T10:30:00.000Z" }] : [],
    nextStep: isDone ? { id: "step-2", title: "Build a page", order: 2, stage: stageRef } : { id: "step-1", title: "Learn basics", order: 1, stage: stageRef },
  };
}

describe("pathway progress mutation ordering", () => {
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;
  beforeEach(() => {
    jest.clearAllMocks();
    clearDashboardQueryCache();
    global.fetch = fetchMock;
    configureApiAuth({ getAccessToken: () => "token", refreshAccessToken: jest.fn() });
    fetchMock.mockImplementation((url: string) => {
      if (url.includes("/progress")) return Promise.resolve(response(progressResponse(0)));
      if (url.includes("/resources")) return Promise.resolve(response({ pathwayId, stages: [], optionalPaidCourses: [] }));
      if (url.includes("/tasks")) return Promise.resolve(response({ pathwayId, stages: [] }));
      throw new Error(`Unexpected request: ${url}`);
    });
  });
  afterEach(() => {
    configureApiAuth(null);
    global.fetch = originalFetch;
  });

  async function seed() {
    await refreshPathwayProgress(pathwayId);
    expect(getPathwayProgressSnapshot(pathwayId)?.progress.progress.completed).toBe(0);
    fetchMock.mockClear();
  }

  function successfulStepWrite() {
    return response({
      stepId: "step-1", status: "COMPLETED", completedAt: "2026-10-24T10:30:00.000Z",
      progress: { completed: 1, total: 2, percentage: 50, nextStepId: "step-2", selfReported: true },
      stageProgress: { completed: 1, total: 2, percentage: 50, stageId: "stage-1" },
      nextStepId: "step-2", xpAwarded: 10,
    });
  }

  it.each(["stale read resolves before write success", "stale read resolves after write success"])("does not let a stale GET win when %s", async (ordering) => {
    await seed();
    let resolveStale!: (value: Response) => void;
    const staleResponse = new Promise<Response>((resolve) => { resolveStale = resolve; });
    let progressCall = 0;
    let resolveWrite!: (value: Response) => void;
    const writeResponse = new Promise<Response>((resolve) => { resolveWrite = resolve; });
    fetchMock.mockImplementation((url: string) => {
      if (url.includes("/steps/step-1/completion")) return writeResponse;
      if (url.includes("/progress")) {
        progressCall += 1;
        if (progressCall === 1) return staleResponse;
        return Promise.resolve(response(progressResponse(1)));
      }
      if (url.includes("/resources")) return Promise.resolve(response({ pathwayId, stages: [], optionalPaidCourses: [] }));
      if (url.includes("/tasks")) return Promise.resolve(response({ pathwayId, stages: [] }));
      throw new Error(`Unexpected request: ${url}`);
    });
    const staleRead = refreshPathwayProgress(pathwayId);
    await Promise.resolve();
    await Promise.resolve();
    const mutation = updateProgressItem(pathwayId, metadata, "step", "step-1", true, () => new Date("2026-10-24T10:30:00.000Z"));
    expect(getPathwayProgressSnapshot(pathwayId)?.progress.completedSteps.map((step) => step.id)).toEqual(["step-1"]);

    if (ordering === "stale read resolves before write success") {
      resolveStale(response(progressResponse(0)));
      await staleRead;
      expect(getPathwayProgressSnapshot(pathwayId)?.progress.progress.completed).toBe(1);
      resolveWrite(successfulStepWrite());
      await mutation;
    } else {
      resolveWrite(successfulStepWrite());
      await mutation;
      resolveStale(response(progressResponse(0)));
      await staleRead;
    }
    await Promise.resolve();
    await Promise.resolve();
    expect(getPathwayProgressSnapshot(pathwayId)?.progress.progress.completed).toBe(1);
    expect(getPathwayProgressSnapshot(pathwayId)?.progress.completedSteps).toHaveLength(1);
  });

  it("optimistically removes a completion and restores it after an Undo failure", async () => {
    await seed();
    // Replace the cached baseline using a successful server read.
    fetchMock.mockImplementation((url: string) => {
      if (url.includes("/progress")) return Promise.resolve(response(progressResponse(1)));
      if (url.includes("/resources")) return Promise.resolve(response({ pathwayId, stages: [], optionalPaidCourses: [] }));
      if (url.includes("/tasks")) return Promise.resolve(response({ pathwayId, stages: [] }));
      throw new Error(`Unexpected request: ${url}`);
    });
    await refreshPathwayProgress(pathwayId);
    expect(getPathwayProgressSnapshot(pathwayId)?.progress.completedSteps).toHaveLength(1);
    let rejectWrite!: (error: Error) => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((_resolve, reject) => { rejectWrite = reject; }));
    const undo = updateProgressItem(pathwayId, metadata, "step", "step-1", false);
    expect(getPathwayProgressSnapshot(pathwayId)?.progress.progress.completed).toBe(0);
    expect(getPathwayProgressSnapshot(pathwayId)?.progress.completedSteps).toHaveLength(0);
    rejectWrite(new Error("offline"));
    await expect(undo).rejects.toMatchObject({ kind: "network" });
    expect(getPathwayProgressSnapshot(pathwayId)?.progress.progress.completed).toBe(1);
    expect(getPathwayProgressSnapshot(pathwayId)?.progress.completedSteps).toHaveLength(1);
  });

  it("locks duplicate writes for the same item while the first request is in flight", async () => {
    await seed();
    let resolveWrite!: (value: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveWrite = resolve; }));
    const first = updateProgressItem(pathwayId, metadata, "step", "step-1", true);
    const second = await updateProgressItem(pathwayId, metadata, "step", "step-1", true);
    expect(second).toBe(false);
    resolveWrite(successfulStepWrite());
    await first;
  });
});
