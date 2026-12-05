import { configureApiAuth } from "@shared/api/client";
import { dashboardApi } from "../dashboardApi";

function response(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

describe("DashboardApi", () => {
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock;
    configureApiAuth({
      getAccessToken: () => "dashboard-access-token",
      refreshAccessToken: jest.fn(),
    });
  });

  afterEach(() => {
    configureApiAuth(null);
    global.fetch = originalFetch;
  });

  it("loads the documented active-pathway response with authentication", async () => {
    fetchMock.mockResolvedValue(
      response({
        career: null,
        pathway: null,
        progress: null,
        steps: [],
      }),
    );

    await expect(dashboardApi.getActivePathway()).resolves.toEqual({
      career: null,
      pathway: null,
      progress: null,
      steps: [],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/me/active-pathway"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer dashboard-access-token",
        }),
      }),
    );
  });

  it("accepts the documented response with no active pathway", async () => {
    fetchMock.mockResolvedValue(response({ steps: [] }));

    await expect(dashboardApi.getActivePathway()).resolves.toEqual({
      career: null,
      pathway: null,
      progress: null,
      steps: [],
    });
  });

  it("rejects malformed active-pathway responses instead of treating them as empty", async () => {
    fetchMock.mockResolvedValue(response({ career: null, pathway: null, progress: null }));

    await expect(dashboardApi.getActivePathway()).rejects.toMatchObject({
      kind: "invalid-response",
    });
  });

  it("loads saved pathway statistics from the user-specific endpoint", async () => {
    fetchMock.mockResolvedValue(
      response([
        {
          career: {
            id: "career-1",
            slug: "frontend-developer",
            title: "Frontend Developer",
            retired: false,
          },
          isActive: true,
          progress: { completed: 2, total: 5, percentage: 40 },
        },
      ]),
    );

    await expect(dashboardApi.getSavedPathways()).resolves.toMatchObject([
      {
        career: { id: "career-1", title: "Frontend Developer" },
        isActive: true,
        progress: { completed: 2, total: 5, percentage: 40 },
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/me/pathways"),
      expect.objectContaining({ headers: expect.any(Object) }),
    );
  });

  it("returns an empty saved-pathway array as a valid zero count", async () => {
    fetchMock.mockResolvedValue(response([]));
    await expect(dashboardApi.getSavedPathways()).resolves.toEqual([]);
  });

  it("returns the countable length for multiple saved pathways", async () => {
    fetchMock.mockResolvedValue(
      response([
        {
          career: {
            id: "career-1",
            slug: "frontend-developer",
            title: "Frontend Developer",
            retired: false,
          },
          isActive: true,
          progress: { completed: 2, total: 5, percentage: 40 },
        },
        {
          career: {
            id: "career-2",
            slug: "data-analyst",
            title: "Data Analyst",
            retired: false,
          },
          isActive: false,
          progress: { completed: 0, total: 3, percentage: 0 },
        },
      ]),
    );
    const pathways = await dashboardApi.getSavedPathways();
    expect(pathways).toHaveLength(2);
  });

  it("only sets an active pathway through the explicit authenticated mutation", async () => {
    fetchMock.mockResolvedValue(
      response({
        career: null,
        pathway: null,
        progress: null,
        steps: [],
      }),
    );
    await dashboardApi.setActivePathway("career-1");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/me/active-pathway"),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ careerId: "career-1" }),
      }),
    );
  });

  it("accepts nullable pathway fields documented by the backend", async () => {
    fetchMock.mockResolvedValue(
      response({
        id: "pathway-1",
        career: {
          id: "career-1",
          title: "Frontend Developer",
          description: null,
          retired: false,
          stageCount: 1,
          stepCount: 1,
          resourceCount: 0,
        },
        progress: null,
        stages: [
          {
            id: "stage-1",
            title: "Foundations",
            order: 1,
            description: null,
            progress: null,
            quiz: null,
            steps: [
              {
                id: "step-1",
                title: "Semantic HTML",
                order: 1,
                status: null,
                description: null,
                skills: [],
                expectedActivity: null,
                careerReadiness: null,
                resources: [],
                tasks: [],
              },
            ],
          },
        ],
      }),
    );

    await expect(dashboardApi.getPathwayDetails("pathway-1")).resolves.toMatchObject({
      career: { description: null },
      progress: null,
      stages: [
        {
          description: null,
          progress: null,
          quiz: null,
          steps: [
            {
              status: null,
              description: null,
              expectedActivity: null,
              careerReadiness: null,
            },
          ],
        },
      ],
    });
  });

  it("loads pathway metadata and detailed learning resources from their read endpoints", async () => {
    fetchMock.mockResolvedValueOnce(
      response({
        id: "pathway-1",
        career: {
          id: "career-1",
          title: "Frontend Developer",
          description: "Build web applications.",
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
            description: "Start with the basics.",
            progress: { completed: 0, total: 1, percentage: 0 },
            quiz: { status: "NOT_TAKEN" },
            steps: [
              {
                id: "step-1",
                title: "Semantic HTML",
                order: 1,
                status: "NOT_STARTED",
                description: "Structure a page.",
                skills: ["HTML"],
                expectedActivity: "Build a page.",
                careerReadiness: "Create a semantic page.",
                resources: [
                  {
                    id: "resource-1",
                    title: "HTML Basics",
                    url: "https://example.com/html",
                    type: "COURSE",
                    costStatus: "FREE",
                    estimatedWeeks: 2,
                    provider: "Example Academy",
                  },
                ],
                tasks: [
                  {
                    id: "task-1",
                    title: "Build a page",
                    goal: "Use semantic tags.",
                    estimatedWeeks: 1,
                    whatToMake: ["A webpage"],
                    hints: ["Use main"],
                    checklist: ["Add a main element"],
                  },
                ],
              },
            ],
          },
        ],
      }),
    );
    await expect(dashboardApi.getPathwayDetails("pathway-1")).resolves.toMatchObject({
      id: "pathway-1",
      career: { id: "career-1", title: "Frontend Developer" },
      stages: [
        {
          id: "stage-1",
          steps: [
            {
              id: "step-1",
              title: "Semantic HTML",
              resources: [{ id: "resource-1", provider: "Example Academy" }],
              tasks: [{ id: "task-1", title: "Build a page" }],
            },
          ],
        },
      ],
    });
    fetchMock.mockResolvedValueOnce(
      response({
        id: "step-1",
        pathwayId: "pathway-1",
        careerId: "career-1",
        title: "Semantic HTML",
        description: null,
        learningObjective: "Use semantic tags.",
        prerequisites: null,
        expectedActivity: "Build a page.",
        order: 1,
        skills: [],
        resources: [],
      }),
    );
    await expect(dashboardApi.getStepDetails("step-1")).resolves.toMatchObject({
      id: "step-1",
      title: "Semantic HTML",
      resources: [],
    });
  });

  it("sets a saved pathway starting point only when explicitly requested", async () => {
    fetchMock.mockResolvedValue(
      response({
        careerId: "career-1",
        startStepId: "step-2",
        progress: {
          completed: 0,
          total: 3,
          percentage: 0,
          nextStepId: "step-2",
          selfReported: true,
          startStepId: "step-2",
        },
      }),
    );
    await dashboardApi.setStartingPoint("career-1", "step-2");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/me/pathways/career-1/starting-point"),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ stepId: "step-2" }),
      }),
    );
  });
});
