import * as SecureStore from "expo-secure-store";
import {
  clearXpStore,
  recordDashboardGoalAction,
  recordQuizResult,
} from "../xpStore";

const mockStorage = new Map<string, string>();

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockStorage.set(key, value);
  }),
}));

describe("quiz reward store", () => {
  beforeEach(() => {
    mockStorage.clear();
    clearXpStore();
    jest.clearAllMocks();
  });

  it("adds XP once and records each distinct result tier", async () => {
    await recordQuizResult("user-1", "quiz-1", "good", 20);
    await recordQuizResult("user-1", "quiz-2", "nice", 30);
    await recordQuizResult("user-1", "quiz-1", "good", 20);

    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      expect.any(String),
      JSON.stringify({
        total: 50,
        awardedQuizIds: ["quiz-1", "quiz-2"],
        earnedQuizTiers: ["good", "nice"],
        goalCompletionsByDay: {},
        awardedGoalKeys: [],
      }),
    );
  });

  it("saves a trophy tier even when a quiz awards no XP", async () => {
    await recordQuizResult("user-1", "quiz-1", "good", 0);

    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      expect.any(String),
      JSON.stringify({
        total: 0,
        awardedQuizIds: [],
        earnedQuizTiers: ["good"],
        goalCompletionsByDay: {},
        awardedGoalKeys: [],
      }),
    );
  });

  it("continues accumulating and retains trophies after the store is recreated", async () => {
    await recordQuizResult("user-1", "quiz-1", "good", 20);
    clearXpStore("user-1");

    await recordQuizResult("user-1", "quiz-2", "full", 30);

    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      expect.any(String),
      JSON.stringify({
        total: 50,
        awardedQuizIds: ["quiz-1", "quiz-2"],
        earnedQuizTiers: ["good", "full"],
        goalCompletionsByDay: {},
        awardedGoalKeys: [],
      }),
    );
  });

  it("reads XP saved before trophy tiers were introduced", async () => {
    mockStorage.set(
      "pathway.quiz-xp.v1.75-73-65-72-2d-31",
      JSON.stringify({ total: 20, awardedQuizIds: ["quiz-1"] }),
    );

    await recordQuizResult("user-1", "quiz-2", "good", 30);

    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      expect.any(String),
      JSON.stringify({
        total: 50,
        awardedQuizIds: ["quiz-1", "quiz-2"],
        earnedQuizTiers: ["good"],
        goalCompletionsByDay: {},
        awardedGoalKeys: [],
      }),
    );
  });

  it("awards daily goals once per day and milestones once per entity", async () => {
    const now = new Date();
    const occurredAt = now.toISOString();
    const day = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    await recordDashboardGoalAction("user-1", "explore-pathway", "career-1", occurredAt);
    await recordDashboardGoalAction("user-1", "explore-pathway", "career-2", occurredAt);
    await recordDashboardGoalAction("user-1", "start-lesson", "step-1", occurredAt);
    await recordDashboardGoalAction("user-1", "start-lesson", "step-2", occurredAt);
    await recordDashboardGoalAction("user-1", "save-career", "career-1", occurredAt);
    await recordDashboardGoalAction("user-1", "save-career", "career-1", occurredAt);
    await recordDashboardGoalAction("user-1", "complete-lesson", "step-1", occurredAt);
    await recordDashboardGoalAction("user-1", "complete-lesson", "step-1", occurredAt);

    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      expect.any(String),
      JSON.stringify({
        total: 40,
        awardedQuizIds: [],
        earnedQuizTiers: [],
        goalCompletionsByDay: {
          [day]: ["explore-pathway", "start-lesson", "save-career", "complete-lesson"],
        },
        awardedGoalKeys: [
          `daily:explore-pathway:${day}`,
          `daily:start-lesson:${day}`,
          "once:save-career:career-1",
          "once:complete-lesson:step-1",
        ],
      }),
    );
  });

  it("marks quiz goals complete without adding a second XP reward", async () => {
    const now = new Date();
    const day = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    await recordDashboardGoalAction("user-1", "quiz-submission", "quiz-1", now.toISOString());

    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      expect.any(String),
      JSON.stringify({
        total: 0,
        awardedQuizIds: [],
        earnedQuizTiers: [],
        goalCompletionsByDay: { [day]: ["quiz-submission"] },
        awardedGoalKeys: [],
      }),
    );
  });
});
