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
              resources: [{ id: "resource-1", isCompleted: false, estimatedWeeks: 4 }],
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

  it("marks a step complete using the pathway completion endpoint", async () => {
    fetchMock.mockResolvedValue(response({ stepId: "step-1", status: "COMPLETED" }));

    await pathwayLearningApi.setStepCompletion("pathway-1", "step-1", true);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/pathways/pathway-1/steps/step-1/completion"),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ completed: true }),
      }),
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
        description: "Learn SQL.",
        outcomes: ["Write queries"],
        url: "https://example.com/sql",
        usageNote: "Use this for the first lesson.",
        nextTask: null,
      }),
    );
    await pathwayLearningApi.getResource("pathway-1", "resource-1", "step-1");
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
      checklist: [{ id: "item-1", isChecked: false }],
    });

    fetchMock.mockResolvedValueOnce(response({ itemId: "item-1", checked: true }));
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
      }),
    );
    await pathwayLearningApi.submitStageQuiz("pathway-1", "stage-1", [
      {
        questionId: "question-1",
        optionId: "option-1",
      },
    ]);
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/v1/pathways/pathway-1/stages/stage-1/quiz/submit"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ answers: [{ questionId: "question-1", optionId: "option-1" }] }),
      }),
    );
  });
});
