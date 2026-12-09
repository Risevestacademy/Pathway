import * as SecureStore from "expo-secure-store";
import { clearXpStore, recordQuizResult } from "../xpStore";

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
      }),
    );
  });

  it("saves a trophy tier even when a quiz awards no XP", async () => {
    await recordQuizResult("user-1", "quiz-1", "good", 0);

    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      expect.any(String),
      JSON.stringify({ total: 0, awardedQuizIds: [], earnedQuizTiers: ["good"] }),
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
      }),
    );
  });
});
