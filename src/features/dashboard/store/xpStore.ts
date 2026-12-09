import * as SecureStore from "expo-secure-store";
import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import { useEffect } from "react";

type LoadStatus = "idle" | "loading" | "success" | "error";
export type QuizResultTier = "full" | "nice" | "good";

interface XpState {
  total: number;
  awardedQuizIds: string[];
  earnedQuizTiers: QuizResultTier[];
  status: LoadStatus;
  errorMessage: string | null;
  load: () => Promise<void>;
  recordResult: (quizId: string, tier: QuizResultTier, amount: number) => Promise<void>;
}

const stores = new Map<string, ReturnType<typeof createXpStore>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isQuizResultTier(value: unknown): value is QuizResultTier {
  return value === "full" || value === "nice" || value === "good";
}

function isQuizResultTierArray(value: unknown): value is QuizResultTier[] {
  return Array.isArray(value) && value.every(isQuizResultTier);
}

function getStorageKey(userId: string): string {
  const encodedUserId = Array.from(userId, (character) =>
    character.codePointAt(0)!.toString(16),
  ).join("-");
  return `pathway.quiz-xp.v1.${encodedUserId}`;
}

function parseXpTotal(raw: string): {
  total: number;
  awardedQuizIds: string[];
  earnedQuizTiers: QuizResultTier[];
} {
  const value: unknown = JSON.parse(raw);
  if (
    !isRecord(value) ||
    typeof value.total !== "number" ||
    !Number.isSafeInteger(value.total) ||
    value.total < 0 ||
    !isStringArray(value.awardedQuizIds) ||
    (value.earnedQuizTiers !== undefined && !isQuizResultTierArray(value.earnedQuizTiers))
  ) {
    throw new Error("Stored XP data is invalid.");
  }
  return {
    total: value.total,
    awardedQuizIds: value.awardedQuizIds,
    earnedQuizTiers: isQuizResultTierArray(value.earnedQuizTiers) ? value.earnedQuizTiers : [],
  };
}

function createXpStore(userId: string) {
  const storageKey = getStorageKey(userId);
  let loadRequest: Promise<void> | null = null;
  let writeQueue: Promise<void> = Promise.resolve();

  return createStore<XpState>((set, get) => ({
    total: 0,
    awardedQuizIds: [],
    earnedQuizTiers: [],
    status: "idle",
    errorMessage: null,

    load: () => {
      if (get().status === "success") return Promise.resolve();
      if (loadRequest) return loadRequest;
      set({ status: "loading", errorMessage: null });
      loadRequest = (async () => {
        try {
          const stored = await SecureStore.getItemAsync(storageKey);
          const data =
            stored === null
              ? { total: 0, awardedQuizIds: [], earnedQuizTiers: [] }
              : parseXpTotal(stored);
          set({ ...data, status: "success", errorMessage: null });
        } catch (error) {
          set({
            status: "error",
            errorMessage: "We couldn't load your XP total from this device.",
          });
          throw error;
        } finally {
          loadRequest = null;
        }
      })();
      return loadRequest;
    },

    recordResult: async (quizId, tier, amount) => {
      if (!Number.isSafeInteger(amount) || amount < 0 || !quizId || !isQuizResultTier(tier)) {
        throw new Error("The quiz result reward is invalid.");
      }

      try {
        await get().load();
      } catch {
        throw new Error("We couldn't save this quiz result to your rewards.");
      }

      const operation = writeQueue.then(async () => {
        const current = get();
        const alreadyAwardedXp = current.awardedQuizIds.includes(quizId);
        const alreadyEarnedTier = current.earnedQuizTiers.includes(tier);
        if ((amount === 0 || alreadyAwardedXp) && alreadyEarnedTier) return;
        const updated = {
          total: alreadyAwardedXp ? current.total : current.total + amount,
          awardedQuizIds:
            amount > 0 && !alreadyAwardedXp
              ? [...current.awardedQuizIds, quizId]
              : current.awardedQuizIds,
          earnedQuizTiers: alreadyEarnedTier
            ? current.earnedQuizTiers
            : [...current.earnedQuizTiers, tier],
        };
        try {
          await SecureStore.setItemAsync(storageKey, JSON.stringify(updated));
          set({ ...updated, status: "success", errorMessage: null });
        } catch {
          const message = "We couldn't save this quiz result to your rewards.";
          set({ status: "error", errorMessage: message });
          throw new Error(message);
        }
      });
      writeQueue = operation.catch(() => undefined);
      await operation;
    },
  }));
}

function getStore(userId: string) {
  let store = stores.get(userId);
  if (!store) {
    store = createXpStore(userId);
    stores.set(userId, store);
  }
  return store;
}

export function useXpTotal(userId: string) {
  const store = getStore(userId);
  const state = useStore(store);

  useEffect(() => {
    void store.getState().load().catch(() => undefined);
  }, [store]);

  return state;
}

export async function recordQuizResult(
  userId: string,
  quizId: string,
  tier: QuizResultTier,
  xpAwarded: number,
): Promise<void> {
  await getStore(userId).getState().recordResult(quizId, tier, xpAwarded);
}

export function clearXpStore(userId?: string): void {
  if (userId === undefined) stores.clear();
  else stores.delete(userId);
}
