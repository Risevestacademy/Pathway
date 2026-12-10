import * as SecureStore from "expo-secure-store";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import {
  clearUserActivityStore,
  recordUserActivity,
  useUserActivity,
} from "../activityStore";

const mockStorage = new Map<string, string>();

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockStorage.set(key, value);
  }),
}));

function getLocalDay(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

describe("user activity store", () => {
  beforeEach(() => {
    mockStorage.clear();
    clearUserActivityStore();
    jest.clearAllMocks();
  });

  it("counts unique pathway starts and quiz submissions by local day", async () => {
    const occurredAt = new Date().toISOString();
    await recordUserActivity("user-1", "career-1", "pathway-start", occurredAt);
    await recordUserActivity("user-1", "career-1", "pathway-start", occurredAt);
    await recordUserActivity("user-1", "quiz-1:submission-1", "quiz-submission", occurredAt);
    await recordUserActivity("user-1", "quiz-1:submission-1", "quiz-submission", occurredAt);
    await recordUserActivity("user-1", "quiz-2:submission-2", "quiz-submission", occurredAt);

    const saved = mockStorage.get("pathway.activity.v1.75-73-65-72-2d-31");
    expect(JSON.parse(saved ?? "null")).toEqual({
      dailyCounts: { [getLocalDay(new Date(occurredAt))]: 3 },
      startedPathwayIds: ["career-1"],
      recentQuizEventIds: ["quiz-1:submission-1", "quiz-2:submission-2"],
    });
  });

  it("retries a failed local write without losing the activity event", async () => {
    const setItemAsync = jest.mocked(SecureStore.setItemAsync);
    setItemAsync.mockRejectedValueOnce(new Error("storage unavailable"));
    const occurredAt = new Date().toISOString();
    const { result } = renderHook(() => useUserActivity("user-1"));
    await waitFor(() => expect(result.current.status).toBe("success"));

    await act(async () => {
      await expect(
        recordUserActivity("user-1", "quiz-1:submission-1", "quiz-submission", occurredAt),
      ).rejects.toThrow("We couldn't save activity history to this device.");
    });

    await act(async () => result.current.retry());

    const saved = mockStorage.get("pathway.activity.v1.75-73-65-72-2d-31");
    expect(JSON.parse(saved ?? "null").recentQuizEventIds).toEqual(["quiz-1:submission-1"]);
  });
});
