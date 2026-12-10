import { dashboardApi } from "../api/dashboardApi";
import { activatePathway, updatePathwayStepStatus } from "../api/dashboardMutations";
import {
  refreshDashboardQueries,
  updateDashboardActivePathwayCache,
  updateDashboardStepCache,
} from "../hooks/useDashboardQueries";
import { recordUserActivity } from "../store/activityStore";
import { recordDashboardGoalAction } from "../store/xpStore";
import { pathwayLearningApi } from "../api/pathwayLearningApi";

jest.mock("../api/dashboardApi", () => ({
  dashboardApi: { setActivePathway: jest.fn() },
}));
jest.mock("../api/pathwayLearningApi", () => ({
  pathwayLearningApi: { setStepCompletion: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock("../hooks/useDashboardQueries", () => ({
  getPathwayProgressSnapshot: jest.fn(),
  refreshPathwayProgress: jest.fn(),
  refreshDashboardQueries: jest.fn().mockResolvedValue(undefined),
  updatePathwayProgressSnapshot: jest.fn(),
  updateDashboardActivePathwayCache: jest.fn(),
  updateDashboardStepCache: jest.fn(),
  updateDashboardStartingPointCache: jest.fn(),
}));
jest.mock("../store/activityStore", () => ({
  recordUserActivity: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../store/xpStore", () => ({
  recordDashboardGoalAction: jest.fn().mockResolvedValue(undefined),
}));

describe("activatePathway", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(dashboardApi.setActivePathway).mockResolvedValue({
      career: { id: "career-1" },
    } as never);
  });

  it("records a pathway start after activation succeeds", async () => {
    await activatePathway("user-1", "career-1");

    expect(recordUserActivity).toHaveBeenCalledWith(
      "user-1",
      "career-1",
      "pathway-start",
      expect.any(String),
    );
    expect(recordDashboardGoalAction).toHaveBeenCalledWith(
      "user-1",
      "start-pathway",
      "career-1",
      expect.any(String),
    );
    expect(updateDashboardActivePathwayCache).toHaveBeenCalled();
    expect(refreshDashboardQueries).toHaveBeenCalledWith("user-1");
  });

  it("rewards an explicitly completed lesson only after the API succeeds", async () => {
    await updatePathwayStepStatus("user-1", "pathway-1", "step-1", "COMPLETED");

    expect(pathwayLearningApi.setStepCompletion).toHaveBeenCalledWith(
      "pathway-1",
      "step-1",
      true,
    );
    expect(recordDashboardGoalAction).toHaveBeenCalledWith(
      "user-1",
      "complete-lesson",
      "step-1",
      expect.any(String),
    );
    expect(updateDashboardStepCache).toHaveBeenCalledWith(
      "user-1",
      "step-1",
      "COMPLETED",
    );
  });

  it("does not reward an unsuccessful lesson completion", async () => {
    jest.mocked(pathwayLearningApi.setStepCompletion).mockRejectedValueOnce(new Error("offline"));

    await expect(
      updatePathwayStepStatus("user-1", "pathway-1", "step-1", "COMPLETED"),
    ).rejects.toThrow("offline");

    expect(recordDashboardGoalAction).not.toHaveBeenCalled();
  });
});
