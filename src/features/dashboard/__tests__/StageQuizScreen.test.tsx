import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StageQuizScreen } from "../screens/StageQuizScreen";
import { pathwayLearningApi } from "../api/pathwayLearningApi";
import { usePathwayDetails } from "../hooks/useDashboardQueries";
import { recordDashboardGoalAction, recordQuizResult } from "../store/xpStore";
import { recordUserActivity } from "../store/activityStore";

jest.mock("../components/DashboardScreenFrame", () => ({
  DashboardScreenFrame: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("../navigation", () => ({ navigateToDashboardTab: jest.fn() }));
jest.mock("../hooks/useDashboardQueries", () => ({ usePathwayDetails: jest.fn() }));
jest.mock("@app/assets/icons/goodstart.svg", () => () => null);
jest.mock("@app/assets/icons/nicework.svg", () => () => null);
jest.mock("@app/assets/icons/fullmark.svg", () => () => null);
jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: jest.fn(() => ({
    state: { status: "authenticated", user: { id: "user-1" } },
  })),
}));
jest.mock("../store/xpStore", () => ({
  recordQuizResult: jest.fn(),
  recordDashboardGoalAction: jest.fn(),
}));
jest.mock("../store/activityStore", () => ({
  recordUserActivity: jest.fn(),
}));
jest.mock("../api/pathwayLearningApi", () => ({
  pathwayLearningApi: {
    getStageQuiz: jest.fn(),
    getStageQuizResult: jest.fn(),
    submitStageQuiz: jest.fn(),
  },
}));

const api = jest.mocked(pathwayLearningApi);
const mockPathwayDetails = jest.mocked(usePathwayDetails);
const mockRecordQuizResult = jest.mocked(recordQuizResult);
const mockRecordDashboardGoalAction = jest.mocked(recordDashboardGoalAction);
const mockRecordUserActivity = jest.mocked(recordUserActivity);
const navigationMock = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  canGoBack: () => true,
};
const navigation = navigationMock as never;
const route = {
  params: {
    pathwayId: "path-1",
    stageId: "stage-1",
    stageTitle: "Foundations",
    careerTitle: "Designer",
  },
} as never;

function makeQuestions(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `question-${index + 1}`,
    prompt: `Prompt ${index + 1}`,
    options: [
      { id: `option-${index + 1}-a`, text: `Option ${index + 1}A` },
      { id: `option-${index + 1}-b`, text: `Option ${index + 1}B` },
    ],
  }));
}

function makeResult(correct: number, total: number) {
  return {
    quizId: "quiz-1",
    score: { correct, total },
    passed: correct >= 4,
    revisitStepId: "step-1",
    breakdown: Array.from({ length: total }, (_, index) => ({
      questionId: `question-${index + 1}`,
      prompt: `Prompt ${index + 1}`,
      selectedOptionId: `option-${index + 1}-a`,
      selectedOptionText: `Option ${index + 1}A`,
      correctOptionId: `option-${index + 1}-a`,
      correctOptionText: `Option ${index + 1}A`,
      isCorrect: index < correct,
    })),
    submittedAt: "2026-12-07T13:17:31.095Z",
    xpAwarded: 20,
    nextStepId: "step-2",
    streak: { current: 3, longest: 7 },
  };
}

describe("StageQuizScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRecordQuizResult.mockResolvedValue(undefined);
    mockRecordDashboardGoalAction.mockResolvedValue(undefined);
    mockRecordUserActivity.mockResolvedValue(undefined);
    mockPathwayDetails.mockReturnValue({
      status: "success",
      data: {
        id: "path-1",
        career: {
          id: "career-1",
          title: "Designer",
          description: null,
          retired: false,
          stageCount: 1,
          stepCount: 2,
          resourceCount: 0,
        },
        progress: {
          completed: 0,
          total: 2,
          percentage: 0,
          nextStepId: "step-1",
          selfReported: true,
        },
        stages: [
          {
            id: "stage-1",
            title: "Foundations",
            order: 1,
            description: null,
            progress: { completed: 0, total: 2, percentage: 0 },
            quiz: { status: "NOT_TAKEN" },
            steps: [
              {
                id: "step-1",
                title: "Design basics",
                order: 1,
                status: "NOT_STARTED",
                description: null,
                skills: [],
                expectedActivity: null,
                careerReadiness: null,
                resources: [],
                tasks: [],
              },
              {
                id: "step-2",
                title: "Core Skills",
                order: 2,
                status: "NOT_STARTED",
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
      },
      retry: jest.fn(),
    } as never);
  });

  it.each([
    [5, "Full marks!"],
    [4, "Nice work!"],
    [2, "Good start!"],
  ])("completes the quiz and shows the %s score tier", async (correct, tier) => {
    const questions = makeQuestions(5);
    const result = makeResult(correct, 5);
    const latestResult = {
      quizId: result.quizId,
      score: result.score,
      passed: result.passed,
      revisitStepId: result.revisitStepId,
      breakdown: result.breakdown,
      submittedAt: result.submittedAt,
    };
    api.getStageQuiz.mockResolvedValue({
      id: "quiz-1",
      stageId: "stage-1",
      questions,
    });
    api.submitStageQuiz.mockResolvedValue(result);
    api.getStageQuizResult.mockResolvedValue(latestResult);

    render(<StageQuizScreen navigation={navigation} route={route} />);

    expect(await screen.findByText("What it covers")).toBeTruthy();
    expect(screen.getByText("Step 1 · Design basics")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Start quiz" }));

    for (let index = 0; index < questions.length; index += 1) {
      const optionName = `Option ${index + 1}A`;
      fireEvent.press(await screen.findByRole("radio", { name: optionName }));
      fireEvent.press(
        screen.getByRole("button", {
          name: index === questions.length - 1 ? "See my result" : "Next question",
        }),
      );
    }

    expect(await screen.findByText(tier)).toBeTruthy();
    expect(api.submitStageQuiz).toHaveBeenCalledWith(
      "path-1",
      "stage-1",
      questions.map((question) => ({
        questionId: question.id,
        optionId: `option-${question.id.replace("question-", "")}-a`,
      })),
    );
    expect(screen.getAllByText("+20 XP")).toHaveLength(2);
    const resultTier = correct === 5 ? "full" : correct === 4 ? "nice" : "good";
    await waitFor(() =>
      expect(mockRecordQuizResult).toHaveBeenCalledWith("user-1", "quiz-1", resultTier, 20),
    );
    await waitFor(() =>
      expect(mockRecordUserActivity).toHaveBeenCalledWith(
        "user-1",
        `quiz-1:${result.submittedAt}`,
        "quiz-submission",
        result.submittedAt,
      ),
    );
    await waitFor(() =>
      expect(mockRecordDashboardGoalAction).toHaveBeenCalledWith(
        "user-1",
        "quiz-submission",
        result.quizId,
        result.submittedAt,
      ),
    );

    fireEvent.press(screen.getByRole("button", { name: "See my answers" }));
    await waitFor(() =>
      expect(api.getStageQuizResult).toHaveBeenCalledWith("path-1", "stage-1"),
    );
    expect(await screen.findByText("Your answers")).toBeTruthy();
    fireEvent.press(
      screen.getByRole("button", { name: `Show the ${correct} correct answers` }),
    );
    expect(
      screen.getByText(
        correct === 5
          ? "Your answer: Option 1A"
          : `Correct answer: Option ${correct + 1}A`,
      ),
    ).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Open Step" }));
    expect(navigationMock.navigate).toHaveBeenCalledWith("LearningStep", { stepId: "step-1" });
  });

  it("retries a failed quiz load", async () => {
    api.getStageQuiz
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ id: "quiz-1", stageId: "stage-1", questions: makeQuestions(1) });

    render(<StageQuizScreen navigation={navigation} route={route} />);

    expect(await screen.findByText("We couldn't load this quiz")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("What it covers")).toBeTruthy();
    expect(api.getStageQuiz).toHaveBeenCalledTimes(2);
  });

  it("opens the returned next step from the result sheet", async () => {
    const questions = makeQuestions(1);
    const result = makeResult(1, 1);
    api.getStageQuiz.mockResolvedValue({ id: "quiz-1", stageId: "stage-1", questions });
    api.submitStageQuiz.mockResolvedValue(result);

    render(<StageQuizScreen navigation={navigation} route={route} />);
    fireEvent.press(await screen.findByRole("button", { name: "Start quiz" }));
    fireEvent.press(await screen.findByRole("radio", { name: "Option 1A" }));
    fireEvent.press(screen.getByRole("button", { name: "See my result" }));
    fireEvent.press(await screen.findByRole("button", { name: "Continue to Core Skills" }));

    expect(navigationMock.navigate).toHaveBeenCalledWith("LearningStep", { stepId: "step-2" });
  });
});
