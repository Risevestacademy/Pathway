import * as SecureStore from "expo-secure-store";
import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import { useEffect } from "react";

type LoadStatus = "idle" | "loading" | "success" | "error";
export type QuizResultTier = "full" | "nice" | "good";
export type DashboardGoalAction =
  | "explore-pathway"
  | "start-pathway"
  | "start-lesson"
  | "complete-lesson"
  | "save-career"
  | "quiz-submission";

export const GOAL_ACTION_REWARD_XP: Record<DashboardGoalAction, number> = {
  "explore-pathway": 10,
  "start-pathway": 15,
  "start-lesson": 5,
  "complete-lesson": 20,
  "save-career": 5,
  "quiz-submission": 0,
};

interface XpState {
  total: number;
  awardedQuizIds: string[];
  earnedQuizTiers: QuizResultTier[];
  goalCompletionsByDay: Record<string, DashboardGoalAction[]>;
  awardedGoalKeys: string[];
  status: LoadStatus;
  errorMessage: string | null;
  load: () => Promise<void>;
  retry: () => Promise<void>;
  recordResult: (quizId: string, tier: QuizResultTier, amount: number) => Promise<void>;
  recordGoalAction: (
    kind: DashboardGoalAction,
    entityId: string,
    occurredAt: string,
  ) => Promise<void>;
}

const stores = new Map<string, ReturnType<typeof createXpStore>>();
const GOAL_HISTORY_DAYS = 140;
const dailyRewardActions: DashboardGoalAction[] = ["explore-pathway", "start-lesson"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function isDashboardGoalAction(value: unknown): value is DashboardGoalAction {
  return (
    value === "explore-pathway" ||
    value === "start-pathway" ||
    value === "start-lesson" ||
    value === "complete-lesson" ||
    value === "save-career" ||
    value === "quiz-submission"
  );
}

function isGoalCompletionsByDay(value: unknown): value is Record<string, DashboardGoalAction[]> {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([day, actions]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Array.isArray(actions) &&
        actions.every(isDashboardGoalAction),
    )
  );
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
  goalCompletionsByDay: Record<string, DashboardGoalAction[]>;
  awardedGoalKeys: string[];
} {
  const value: unknown = JSON.parse(raw);
  if (
    !isRecord(value) ||
    typeof value.total !== "number" ||
    !Number.isSafeInteger(value.total) ||
    value.total < 0 ||
    !isStringArray(value.awardedQuizIds) ||
    (value.earnedQuizTiers !== undefined && !isQuizResultTierArray(value.earnedQuizTiers)) ||
    (value.goalCompletionsByDay !== undefined &&
      !isGoalCompletionsByDay(value.goalCompletionsByDay)) ||
    (value.awardedGoalKeys !== undefined && !isStringArray(value.awardedGoalKeys))
  ) {
    throw new Error("Stored XP data is invalid.");
  }
  return {
    total: value.total,
    awardedQuizIds: value.awardedQuizIds,
    earnedQuizTiers: isQuizResultTierArray(value.earnedQuizTiers) ? value.earnedQuizTiers : [],
    goalCompletionsByDay: isGoalCompletionsByDay(value.goalCompletionsByDay)
      ? value.goalCompletionsByDay
      : {},
    awardedGoalKeys: isStringArray(value.awardedGoalKeys) ? value.awardedGoalKeys : [],
  };
}

function getLocalDay(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getGoalCutoffDay(today: Date): string {
  const cutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  cutoff.setDate(cutoff.getDate() - (GOAL_HISTORY_DAYS - 1));
  return getLocalDay(cutoff);
}

function getRecentGoalCompletions(
  completions: Record<string, DashboardGoalAction[]>,
  today: Date,
): Record<string, DashboardGoalAction[]> {
  const todayKey = getLocalDay(today);
  const cutoffKey = getGoalCutoffDay(today);
  return Object.fromEntries(
    Object.entries(completions).filter(([day]) => day >= cutoffKey && day <= todayKey),
  );
}

function getGoalAwardKey(kind: DashboardGoalAction, entityId: string, day: string): string | null {
  if (GOAL_ACTION_REWARD_XP[kind] === 0) return null;
  if (dailyRewardActions.includes(kind)) return `daily:${kind}:${day}`;
  return `once:${kind}:${encodeURIComponent(entityId)}`;
}

function getRecentGoalAwardKeys(keys: string[], today: Date): string[] {
  const cutoffKey = getGoalCutoffDay(today);
  const todayKey = getLocalDay(today);
  return keys.filter((key) => {
    if (!key.startsWith("daily:")) return true;
    const day = key.slice(key.lastIndexOf(":") + 1);
    return day >= cutoffKey && day <= todayKey;
  });
}

function createXpStore(userId: string) {
  const storageKey = getStorageKey(userId);
  let loadRequest: Promise<void> | null = null;
  let writeQueue: Promise<void> = Promise.resolve();
  const pendingGoalActions: {
    kind: DashboardGoalAction;
    entityId: string;
    occurredAt: string;
  }[] = [];

  return createStore<XpState>((set, get) => ({
    total: 0,
    awardedQuizIds: [],
    earnedQuizTiers: [],
    goalCompletionsByDay: {},
    awardedGoalKeys: [],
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
              ? {
                  total: 0,
                  awardedQuizIds: [],
                  earnedQuizTiers: [],
                  goalCompletionsByDay: {},
                  awardedGoalKeys: [],
                }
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

    retry: async () => {
      if (pendingGoalActions.length === 0) return get().load();
      for (const action of [...pendingGoalActions]) {
        await get().recordGoalAction(action.kind, action.entityId, action.occurredAt);
      }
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
          goalCompletionsByDay: current.goalCompletionsByDay,
          awardedGoalKeys: current.awardedGoalKeys,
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

    recordGoalAction: async (kind, entityId, occurredAt) => {
      if (!isDashboardGoalAction(kind) || !entityId) {
        throw new Error("The dashboard goal action is invalid.");
      }
      const eventDate = new Date(occurredAt);
      if (Number.isNaN(eventDate.getTime())) {
        throw new Error("The dashboard goal date is invalid.");
      }
      const pendingAction = { kind, entityId, occurredAt };

      try {
        await get().load();
      } catch {
        if (
          !pendingGoalActions.some(
            (action) =>
              action.kind === kind &&
              action.entityId === entityId &&
              action.occurredAt === occurredAt,
          )
        ) {
          pendingGoalActions.push(pendingAction);
        }
        throw new Error("We couldn't save your goal progress on this device.");
      }

      const operation = writeQueue.then(async () => {
        const current = get();
        const today = new Date();
        const day = getLocalDay(eventDate);
        const recentCompletions = getRecentGoalCompletions(
          current.goalCompletionsByDay,
          today,
        );
        const dayActions = recentCompletions[day] ?? [];
        const hasCompletion = dayActions.includes(kind);
        const goalCompletionsByDay =
          day >= getGoalCutoffDay(today) &&
          day <= getLocalDay(today) &&
          !hasCompletion
            ? { ...recentCompletions, [day]: [...dayActions, kind] }
            : recentCompletions;
        const awardKey = getGoalAwardKey(kind, entityId, day);
        const shouldAward = Boolean(awardKey && !current.awardedGoalKeys.includes(awardKey));
        const awardedGoalKeys = getRecentGoalAwardKeys(
          shouldAward && awardKey
            ? [...current.awardedGoalKeys, awardKey]
            : current.awardedGoalKeys,
          today,
        );
        const reward = shouldAward ? GOAL_ACTION_REWARD_XP[kind] : 0;
        if (!Number.isSafeInteger(current.total + reward)) {
          throw new Error("The dashboard XP total is too large to update safely.");
        }
        const updated = {
          total: current.total + reward,
          awardedQuizIds: current.awardedQuizIds,
          earnedQuizTiers: current.earnedQuizTiers,
          goalCompletionsByDay,
          awardedGoalKeys,
        };
        if (
          hasCompletion &&
          !shouldAward &&
          JSON.stringify(goalCompletionsByDay) === JSON.stringify(current.goalCompletionsByDay)
        ) {
          const index = pendingGoalActions.findIndex(
            (action) =>
              action.kind === kind &&
              action.entityId === entityId &&
              action.occurredAt === occurredAt,
          );
          if (index >= 0) pendingGoalActions.splice(index, 1);
          return;
        }

        try {
          await SecureStore.setItemAsync(storageKey, JSON.stringify(updated));
          set({ ...updated, status: "success", errorMessage: null });
          const index = pendingGoalActions.findIndex(
            (action) =>
              action.kind === kind &&
              action.entityId === entityId &&
              action.occurredAt === occurredAt,
          );
          if (index >= 0) pendingGoalActions.splice(index, 1);
        } catch {
          if (
            !pendingGoalActions.some(
              (action) =>
                action.kind === kind &&
                action.entityId === entityId &&
                action.occurredAt === occurredAt,
            )
          ) {
            pendingGoalActions.push(pendingAction);
          }
          const message = "We couldn't save your goal progress on this device.";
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

export async function recordDashboardGoalAction(
  userId: string,
  kind: DashboardGoalAction,
  entityId: string,
  occurredAt: string,
): Promise<void> {
  await getStore(userId).getState().recordGoalAction(kind, entityId, occurredAt);
}

export function clearXpStore(userId?: string): void {
  if (userId === undefined) stores.clear();
  else stores.delete(userId);
}
