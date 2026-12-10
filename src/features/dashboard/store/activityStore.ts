import * as SecureStore from "expo-secure-store";
import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import { useEffect } from "react";

type LoadStatus = "idle" | "loading" | "success" | "error";
export type UserActivityKind = "pathway-start" | "quiz-submission";

interface ActivityState {
  dailyCounts: Record<string, number>;
  startedPathwayIds: string[];
  recentQuizEventIds: string[];
  status: LoadStatus;
  errorMessage: string | null;
  load: () => Promise<void>;
  retry: () => Promise<void>;
  record: (id: string, kind: UserActivityKind, occurredAt: string) => Promise<void>;
}

interface StoredActivity {
  dailyCounts: Record<string, number>;
  startedPathwayIds: string[];
  recentQuizEventIds: string[];
}

const stores = new Map<string, ReturnType<typeof createActivityStore>>();
const MAX_RECENT_QUIZ_EVENTS = 256;
const ACTIVITY_DAYS = 140;

interface ActivityEvent {
  id: string;
  kind: UserActivityKind;
  occurredAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function getLocalDay(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCutoffDay(today: Date): string {
  const cutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  cutoff.setDate(cutoff.getDate() - (ACTIVITY_DAYS - 1));
  return getLocalDay(cutoff);
}

function getRecentDailyCounts(dailyCounts: Record<string, number>, today: Date): Record<string, number> {
  const todayDay = getLocalDay(today);
  const cutoffDay = getCutoffDay(today);
  return Object.fromEntries(
    Object.entries(dailyCounts).filter(([day]) => day >= cutoffDay && day <= todayDay),
  );
}

function parseActivity(raw: string): StoredActivity {
  const value: unknown = JSON.parse(raw);
  if (
    !isRecord(value) ||
    !isRecord(value.dailyCounts) ||
    !isStringArray(value.startedPathwayIds) ||
    !isStringArray(value.recentQuizEventIds)
  ) {
    throw new Error("Stored activity data is invalid.");
  }

  const dailyCounts: Record<string, number> = {};
  for (const [day, count] of Object.entries(value.dailyCounts)) {
    if (!isDay(day) || typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) {
      throw new Error("Stored activity data is invalid.");
    }
    dailyCounts[day] = count;
  }

  return {
    dailyCounts,
    startedPathwayIds: value.startedPathwayIds,
    recentQuizEventIds: value.recentQuizEventIds,
  };
}

function getStorageKey(userId: string): string {
  const encodedUserId = Array.from(userId, (character) =>
    character.codePointAt(0)!.toString(16),
  ).join("-");
  return `pathway.activity.v1.${encodedUserId}`;
}

function createActivityStore(userId: string) {
  const storageKey = getStorageKey(userId);
  let loadRequest: Promise<void> | null = null;
  let writeQueue: Promise<void> = Promise.resolve();
  const pendingEvents: ActivityEvent[] = [];

  const removePendingEvent = (event: ActivityEvent) => {
    const index = pendingEvents.findIndex(
      (pending) => pending.id === event.id && pending.kind === event.kind,
    );
    if (index >= 0) pendingEvents.splice(index, 1);
  };

  return createStore<ActivityState>((set, get) => ({
    dailyCounts: {},
    startedPathwayIds: [],
    recentQuizEventIds: [],
    status: "idle",
    errorMessage: null,

    load: () => {
      if (get().status === "success") return Promise.resolve();
      if (loadRequest) return loadRequest;
      set({ status: "loading", errorMessage: null });
      loadRequest = (async () => {
        try {
          const stored = await SecureStore.getItemAsync(storageKey);
          const activity =
            stored === null
              ? { dailyCounts: {}, startedPathwayIds: [], recentQuizEventIds: [] }
              : parseActivity(stored);
          set({
            ...activity,
            dailyCounts: getRecentDailyCounts(activity.dailyCounts, new Date()),
            status: "success",
            errorMessage: null,
          });
        } catch (error) {
          set({
            status: "error",
            errorMessage: "We couldn't load activity history from this device.",
          });
          throw error;
        } finally {
          loadRequest = null;
        }
      })();
      return loadRequest;
    },

    retry: async () => {
      if (pendingEvents.length === 0) return get().load();
      for (const event of [...pendingEvents]) {
        await get().record(event.id, event.kind, event.occurredAt);
      }
    },

    record: async (id, kind, occurredAt) => {
      if (!id || (kind !== "pathway-start" && kind !== "quiz-submission")) {
        throw new Error("The activity event is invalid.");
      }
      const eventDate = new Date(occurredAt);
      if (Number.isNaN(eventDate.getTime())) throw new Error("The activity date is invalid.");
      const event = { id, kind, occurredAt };

      try {
        await get().load();
      } catch {
        if (!pendingEvents.some((pending) => pending.id === id && pending.kind === kind)) {
          pendingEvents.push(event);
        }
        throw new Error("We couldn't save activity history to this device.");
      }

      const operation = writeQueue.then(async () => {
        const current = get();
        if (
          kind === "pathway-start" &&
          current.startedPathwayIds.includes(id)
        ) {
          removePendingEvent(event);
          return;
        }
        if (
          kind === "quiz-submission" &&
          current.recentQuizEventIds.includes(id)
        ) {
          removePendingEvent(event);
          return;
        }

        const today = new Date();
        const todayDay = getLocalDay(today);
        const cutoffDay = getCutoffDay(today);
        const eventDay = getLocalDay(eventDate);
        const dailyCounts = getRecentDailyCounts(current.dailyCounts, today);
        if (eventDay >= cutoffDay && eventDay <= todayDay) {
          dailyCounts[eventDay] = (dailyCounts[eventDay] ?? 0) + 1;
        }

        const updated: StoredActivity = {
          dailyCounts,
          startedPathwayIds:
            kind === "pathway-start"
              ? [...current.startedPathwayIds, id]
              : current.startedPathwayIds,
          recentQuizEventIds:
            kind === "quiz-submission"
              ? [...current.recentQuizEventIds, id].slice(-MAX_RECENT_QUIZ_EVENTS)
              : current.recentQuizEventIds,
        };
        try {
          await SecureStore.setItemAsync(storageKey, JSON.stringify(updated));
          set({ ...updated, status: "success", errorMessage: null });
          removePendingEvent(event);
        } catch {
          if (!pendingEvents.some((pending) => pending.id === id && pending.kind === kind)) {
            pendingEvents.push(event);
          }
          const message = "We couldn't save activity history to this device.";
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
    store = createActivityStore(userId);
    stores.set(userId, store);
  }
  return store;
}

export function useUserActivity(userId: string) {
  const store = getStore(userId);
  const state = useStore(store);

  useEffect(() => {
    void store.getState().load().catch(() => undefined);
  }, [store]);

  return state;
}

export async function recordUserActivity(
  userId: string,
  id: string,
  kind: UserActivityKind,
  occurredAt: string,
): Promise<void> {
  await getStore(userId).getState().record(id, kind, occurredAt);
}

export function clearUserActivityStore(userId?: string): void {
  if (userId === undefined) stores.clear();
  else stores.delete(userId);
}
