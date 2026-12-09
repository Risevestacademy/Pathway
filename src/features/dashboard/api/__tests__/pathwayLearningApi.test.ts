import { configureApiAuth } from "@shared/api/client";
import { pathwayLearningApi } from "../pathwayLearningApi";

function response(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

describe("PathwayLearningApi", () => {
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock;
    configureApiAuth({
      getAccessToken: () => "pathway-access-token",
      refreshAccessToken: jest.fn(),
    });
  });

  afterEach(() => {
    configureApiAuth(null);
    global.fetch = originalFetch;
  });

  it("loads resource cards with completion and duration", async () => {
    fetchMock.mockResolvedValue(
      response({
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
                title: "Learn HTML",
                order: 1,
                status: "NOT_STARTED",
                completedAt: null,
                resources: [
                  {
                    id: "resource-1",
                    title: "HTML Basics",
                    provider: "Example",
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
      }),
    );

    await expect(pathwayLearningApi.getResources("pathway-1")).resolves.toMatchObject({
      stages: [
        {
          steps: [
            {
              resources: [{ id: "resource-1", isCompleted: false, estimatedWeeks: 4, lastCheckedDate: "2026-09-12T00:00:00.000Z" }],
            },
          ],
        },
      ],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/pathways/pathway-1/resources"),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: expect.any(String) }),
      }),
    );
  });

  it("normalizes nullable and missing resource fields", async () => {
    fetchMock.mockResolvedValue(
      response({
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
                title: "Learn HTML",
                order: 1,
                status: "NOT_STARTED",
                resources: [
                  {
                    id: "resource-1",
                    title: "HTML Basics",
                    provider: "Example",
                    type: "COURSE",
                    costStatus: "FREE",
                    isCompleted: false,
                    lastCheckedDate: null,
                  },
                ],
              },
            ],
          },
        ],
      }),
    );

    await expect(pathwayLearningApi.getResources("pathway-1")).resolves.toMatchObject({
      stages: [
        {
          steps: [
            {
              completedAt: null,
              resources: [
                {
                  estimatedWeeks: null,
                  completedAt: null,
                  lastCheckedDate: null,
                },
              ],
            },
          ],
        },
      ],
      optionalPaidCourses: [],
    });
  });

  it("accepts an empty resources stage list", async () => {
    fetchMock.mockResolvedValue(response({ pathwayId: "pathway-1", stages: [] }));

    await expect(pathwayLearningApi.getResources("pathway-1")).resolves.toEqual({
      pathwayId: "pathway-1",
      stages: [],
      optionalPaidCourses: [],
    });
  });

  it("accepts stages with empty step and resource arrays", async () => {
    fetchMock.mockResolvedValue(
      response({
        pathwayId: "pathway-1",
        stages: [
          {
            id: "stage-1",
            title: "Empty stage",
            order: 1,
            progress: { completed: 0, total: 0, percentage: 0 },
            quiz: { status: "NOT_TAKEN" },
            steps: [],
          },
          {
            id: "stage-2",
            title: "Stage with empty resources",
            order: 2,
            progress: { completed: 0, total: 1, percentage: 0 },
            quiz: { status: "NOT_TAKEN" },
            steps: [
              {
                id: "step-1",
                title: "Learn HTML",
                order: 1,
                status: "NOT_STARTED",
                resources: [],
              },
            ],
          },
        ],
        optionalPaidCourses: [],
      }),
    );

    await expect(pathwayLearningApi.getResources("pathway-1")).resolves.toMatchObject({
      stages: [
        { steps: [] },
        { steps: [{ resources: [] }] },
      ],
      optionalPaidCourses: [],
    });
  });

  it("normalizes malformed optional resource fields instead of rejecting the payload", async () => {
    fetchMock.mockResolvedValue(
      response({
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
                title: "Learn HTML",
                order: 1,
                status: "NOT_STARTED",
                resources: [
                  {
                    id: "resource-1",
                    title: "HTML Basics",
                    provider: "Example",
                    type: "COURSE",
                    costStatus: "FREE",
                    estimatedWeeks: "unknown",
                    isCompleted: false,
                    completedAt: 123,
                    lastCheckedDate: {},
                    certificationCost: 150,
                  },
                ],
              },
            ],
          },
        ],
        optionalPaidCourses: [],
      }),
    );

    await expect(pathwayLearningApi.getResources("pathway-1")).resolves.toMatchObject({
      stages: [
        {
          steps: [
            {
              resources: [
                {
                  estimatedWeeks: null,
                  completedAt: null,
                  lastCheckedDate: null,
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("falls back to NOT_STARTED for an unknown resource step status", async () => {
    fetchMock.mockResolvedValue(
      response({
        pathwayId: "pathway-1",
        stages: [
          {
            id: "stage-1",
            title: "Foundations",
            order: 1,
            progress: { completed: 0, total: 0, percentage: 0 },
            quiz: { status: "NOT_TAKEN" },
            steps: [
              {
                id: "step-1",
                title: "Learn HTML",
                order: 1,
                status: "NEW_BACKEND_STATUS",
                resources: [],
              },
            ],
          },
        ],
        optionalPaidCourses: [],
      }),
    );

    await expect(pathwayLearningApi.getResources("pathway-1")).resolves.toMatchObject({
      stages: [{ steps: [{ status: "NOT_STARTED" }] }],
    });
  });

  it("marks a step complete using the pathway completion endpoint", async () => {
    fetchMock.mockResolvedValue(response({
      stepId: "step-1",
      status: "COMPLETED",
      completedAt: "2026-10-24T10:30:00.000Z",
      progress: { completed: 1, total: 1, percentage: 100, nextStepId: null, selfReported: true },
      stageProgress: { completed: 1, total: 1, percentage: 100, stageId: "stage-1" },
      nextStepId: null,
      xpAwarded: 10,
    }));

    await pathwayLearningApi.setStepCompletion("pathway-1", "step-1", true);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/pathways/pathway-1/steps/step-1/completion"),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ completed: true }),
      }),
    );
  });

  it("parses every documented field from GET pathway progress", async () => {
    const dto = {
      pathwayId: "pathway-1",
      progress: { completed: 1, total: 2, percentage: 50, selfReported: true },
      stages: [
        {
          id: "stage-1",
          title: "Foundations",
          order: 1,
          progress: { completed: 1, total: 2, percentage: 50 },
          quiz: { status: "TAKEN", score: { correct: 3, total: 5 } },
        },
        {
          id: "stage-2",
          title: "Next stage",
          order: 2,
          progress: { completed: 0, total: 0, percentage: 0 },
          quiz: null,
        },
      ],
      completedSteps: [
        {
          id: "step-1",
          title: "Learn basics",
          order: 1,
          stage: { id: "stage-1", title: "Foundations", order: 1 },
          completedAt: "2026-10-24T10:30:00.000Z",
        },
      ],
      nextStep: {
        id: "step-2",
        title: "Build a page",
        order: 2,
        stage: { id: "stage-1", title: "Foundations", order: 1 },
      },
    };
    fetchMock.mockResolvedValue(response(dto));
    await expect(pathwayLearningApi.getProgress("pathway-1")).resolves.toEqual(dto);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/pathways/pathway-1/progress"),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: expect.any(String) }) }),
    );
  });

  it("requests a resource with its originating step for step-specific context", async () => {
    fetchMock.mockResolvedValue(
      response({
        id: "resource-1",
        title: "SQL for beginners",
        provider: "Pathway Academy",
        type: "COURSE",
        costStatus: "FREE",
        estimatedWeeks: 4,
        isCompleted: false,
        completedAt: null,
        lastCheckedDate: "2026-09-12T00:00:00.000Z",
        description: "Learn SQL.",
        outcomes: ["Write queries"],
        url: "https://example.com/sql",
        usageNote: "Use this for the first lesson.",
        nextTask: null,
      }),
    );
    await expect(pathwayLearningApi.getResource("pathway-1", "resource-1", "step-1")).resolves.toMatchObject({
      lastCheckedDate: "2026-09-12T00:00:00.000Z",
      completedAt: null,
      outcomes: ["Write queries"],
      nextTask: null,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/pathways/pathway-1/resources/resource-1?stepId=step-1"),
      expect.any(Object),
    );
  });

  it("loads task checklists and updates an individual checklist item", async () => {
    fetchMock.mockResolvedValueOnce(
      response({
        id: "task-1",
        title: "Analyze a dataset",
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
          { id: "item-1", text: "Check missing values", isChecked: false, checkedAt: null },
        ],
        helpfulLinks: [],
      }),
    );
    await expect(pathwayLearningApi.getTask("pathway-1", "task-1")).resolves.toMatchObject({
      stepId: "step-1",
      completedAt: null,
      checklist: [{ id: "item-1", isChecked: false, checkedAt: null }],
    });

    fetchMock.mockResolvedValueOnce(response({ itemId: "item-1", taskId: "task-1", checked: true, checkedAt: "2026-10-24T10:30:00.000Z", checklistChecked: 1, checklistTotal: 1 }));
    await pathwayLearningApi.setTaskChecklistItem("pathway-1", "task-1", "item-1", true);
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/v1/pathways/pathway-1/tasks/task-1/checklist/item-1"),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ checked: true }),
      }),
    );
  });

  it("loads quizzes and submits answer IDs without exposing correct answers", async () => {
    fetchMock.mockResolvedValueOnce(
      response({
        id: "quiz-1",
        stageId: "stage-1",
        questions: [
          {
            id: "question-1",
            prompt: "Which tag is semantic?",
            options: [{ id: "option-1", text: "main" }],
          },
        ],
      }),
    );
    await expect(pathwayLearningApi.getStageQuiz("pathway-1", "stage-1")).resolves.toMatchObject({
      questions: [{ options: [{ id: "option-1" }] }],
    });

    fetchMock.mockResolvedValueOnce(
      response({
        quizId: "quiz-1",
        score: { correct: 1, total: 1 },
        passed: true,
        revisitStepId: null,
        breakdown: [
          {
            questionId: "question-1",
            prompt: "Which tag is semantic?",
            selectedOptionId: "option-1",
            selectedOptionText: "main",
            correctOptionId: "option-1",
            correctOptionText: "main",
            isCorrect: true,
          },
        ],
        submittedAt: "2026-01-01T00:00:00.000Z",
        xpAwarded: 20,
        nextStepId: null,
        streak: { current: 3, longest: 7 },
      }),
    );
    const submitted = await pathwayLearningApi.submitStageQuiz("pathway-1", "stage-1", [
      {
        questionId: "question-1",
        optionId: "option-1",
      },
    ]);
    expect(submitted).toMatchObject({
      xpAwarded: 20,
      nextStepId: null,
      streak: { current: 3, longest: 7 },
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/v1/pathways/pathway-1/stages/stage-1/quiz/submit"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ answers: [{ questionId: "question-1", optionId: "option-1" }] }),
      }),
    );

    fetchMock.mockResolvedValueOnce(
      response({
        quizId: "quiz-1",
        score: { correct: 1, total: 1 },
        passed: true,
        revisitStepId: null,
        breakdown: [
          {
            questionId: "question-1",
            prompt: "Which tag is semantic?",
            selectedOptionId: "option-1",
            selectedOptionText: "main",
            correctOptionId: "option-1",
            correctOptionText: "main",
            isCorrect: true,
          },
        ],
        submittedAt: "2026-01-01T00:00:00.000Z",
      }),
    );
    await expect(
      pathwayLearningApi.getStageQuizResult("pathway-1", "stage-1"),
    ).resolves.toMatchObject({ quizId: "quiz-1", score: { correct: 1, total: 1 } });
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/v1/pathways/pathway-1/stages/stage-1/quiz/result"),
      expect.objectContaining({ method: "GET" }),
    );
  });
});
