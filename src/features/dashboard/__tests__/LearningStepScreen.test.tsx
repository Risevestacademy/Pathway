import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { LearningStepScreen } from "../screens/LearningStepScreen";
import { usePathwayStepDetails } from "../hooks/useDashboardQueries";
import { recordDashboardGoalAction } from "../store/xpStore";
import { updatePathwayStepStatus } from "../api/dashboardMutations";

jest.mock("../components/DashboardScreenFrame", () => ({
  DashboardScreenFrame: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("../navigation", () => ({ navigateToDashboardTab: jest.fn() }));
jest.mock("../hooks/useDashboardQueries", () => ({
  usePathwayStepDetails: jest.fn(),
}));
jest.mock("../api/dashboardMutations", () => ({
  updatePathwayStepStatus: jest.fn(),
}));
jest.mock("../store/xpStore", () => ({
  recordDashboardGoalAction: jest.fn(),
}));
jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: () => ({ state: { status: "authenticated", user: { id: "user-1" } } }),
}));

const mockUsePathwayStepDetails = jest.mocked(usePathwayStepDetails);
const mockRecordDashboardGoalAction = jest.mocked(recordDashboardGoalAction);
const mockUpdatePathwayStepStatus = jest.mocked(updatePathwayStepStatus);

describe("LearningStepScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRecordDashboardGoalAction.mockResolvedValue(undefined);
    mockUpdatePathwayStepStatus.mockResolvedValue(undefined);
    mockUsePathwayStepDetails.mockReturnValue({
      status: "success",
      data: {
        id: "step-1",
        pathwayId: "pathway-1",
        careerId: "career-1",
        title: "Semantic HTML",
        description: null,
        learningObjective: "Use semantic elements.",
        prerequisites: null,
        expectedActivity: "Build a page.",
        order: 1,
        skills: [],
        resources: [],
      },
      errorMessage: null,
      retry: jest.fn(),
    } as never);
  });

  it("records a lesson start after the lesson details load", async () => {
    render(
      <LearningStepScreen
        navigation={{ navigate: jest.fn(), goBack: jest.fn() } as never}
        route={{ params: { stepId: "step-1" } } as never}
      />,
    );

    await waitFor(() =>
      expect(mockRecordDashboardGoalAction).toHaveBeenCalledWith(
        "user-1",
        "start-lesson",
        "step-1",
        expect.any(String),
      ),
    );
    fireEvent.press(screen.getByRole("button", { name: "Mark complete" }));
    await waitFor(() =>
      expect(mockUpdatePathwayStepStatus).toHaveBeenCalledWith(
        "user-1",
        "pathway-1",
        "step-1",
        "COMPLETED",
      ),
    );
  });
});
