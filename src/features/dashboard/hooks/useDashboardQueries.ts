import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { ApiRequestError } from "@shared/api/client";
import { dashboardApi } from "../api/dashboardApi";
import { pathwayLearningApi } from "../api/pathwayLearningApi";
import type {
  ActivePathwayResponseDto,
  ActivePathwayProgressDto,
  ActivePathwayStepStatus,
  DashboardLoadStatus,
  PathwayMetadataDto,
  PathwayProgressScreenDataDto,
  PathwayProgressResponseDto,
  PathwayResourcesDto,
  PathwayTasksDto,
  PathwayStepDetailDto,
  SavedPathwayDto,
  StepProgressStatus,
} from "../types";

const ACTIVE_PATHWAY_ERROR = "We couldn't load your pathway. Check your connection and try again.";
const SAVED_PATHWAYS_ERROR = "We couldn't load saved pathways. Check your connection and try again.";
const STALE_TIME_MS = 30_000;

export const dashboardQueryKeys = {
  activePathway: (userId: string) => ["dashboard", "active-pathway", userId] as const,
  savedPathways: (userId: string) => ["dashboard", "saved-pathways", userId] as const,
  pathwayDetails: (pathwayId: string) => ["pathways", pathwayId] as const,
  stepDetails: (stepId: string) => ["pathway-steps", stepId] as const,
};

export interface DashboardQuerySnapshot<T> {
  data: T | null;
  status: DashboardLoadStatus;
  fetchStatus: "idle" | "fetching";
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
  errorMessage: string | null;
  errorStatus: number | null;
  debugErrorMessage?: string | null;
  updatedAt: number | null;
}

interface QueryRecord<T> {
  snapshot: DashboardQuerySnapshot<T>;
  listeners: Set<() => void>;
  request: Promise<void> | null;
  requestGeneration: number;
}

const activeRecords = new Map<string, QueryRecord<ActivePathwayResponseDto>>();
const savedRecords = new Map<string, QueryRecord<SavedPathwayDto[]>>();
const pathwayRecords = new Map<string, QueryRecord<PathwayMetadataDto | null>>();
const stepRecords = new Map<string, QueryRecord<PathwayStepDetailDto>>();
const pathwayProgressRecords = new Map<string, QueryRecord<PathwayProgressScreenDataDto>>();
const pathwayProgressEndpointRecords = new Map<string, QueryRecord<PathwayProgressResponseDto>>();
const pathwayResourceEndpointRecords = new Map<string, QueryRecord<PathwayResourcesDto>>();
const pathwayTaskEndpointRecords = new Map<string, QueryRecord<PathwayTasksDto>>();

function createRecord<T>(): QueryRecord<T> {
  return {
    snapshot: {
      data: null,
      status: "loading",
      fetchStatus: "idle",
      isPending: true,
      isFetching: false,
      isError: false,
      errorMessage: null,
      errorStatus: null,
      debugErrorMessage: null,
      updatedAt: null,
    },
    listeners: new Set(),
    request: null,
    requestGeneration: 0,
  };
}

function getRecord<T>(
  records: Map<string, QueryRecord<T>>,
  userId: string,
): QueryRecord<T> {
  let record = records.get(userId);
  if (!record) {
    record = createRecord<T>();
    records.set(userId, record);
  }
  return record;
}

function publish<T>(
  record: QueryRecord<T>,
  patch: Partial<DashboardQuerySnapshot<T>>,
): void {
  const next = { ...record.snapshot, ...patch };
  next.isPending = next.status === "loading";
  next.isFetching = next.fetchStatus === "fetching";
  next.isError = next.status === "error";
  record.snapshot = next;
  record.listeners.forEach((listener) => listener());
}

function subscribe<T>(record: QueryRecord<T>, listener: () => void): () => void {
  record.listeners.add(listener);
  return () => record.listeners.delete(listener);
}

function errorInfo(error: unknown, fallback: string): {
  errorMessage: string;
  errorStatus: number | null;
} {
  if (error instanceof ApiRequestError) {
    if (error.kind === "network") {
      return {
        errorMessage: "Unable to connect. Check your internet connection and try again.",
        errorStatus: 0,
      };
    }
    return {
      errorMessage:
        error.status === 401
          ? "Your session has expired. Please sign in again."
          : fallback,
      errorStatus: error.status,
    };
  }
  return { errorMessage: fallback, errorStatus: null };
}

async function loadQuery<T>(
  record: QueryRecord<T>,
  fetcher: () => Promise<T>,
  fallback: string,
  force: boolean,
  onData?: (data: T) => void,
): Promise<void> {
  if (record.request && !force) return record.request;
  const isFresh =
    record.snapshot.data !== null &&
    record.snapshot.updatedAt !== null &&
    Date.now() - record.snapshot.updatedAt < STALE_TIME_MS;
  if (!force && isFresh) return;
  const generation = ++record.requestGeneration;

  publish(record, {
    status: record.snapshot.data === null ? "loading" : "success",
    fetchStatus: "fetching",
    errorMessage: null,
    errorStatus: null,
    debugErrorMessage: null,
  });

  const request = (async () => {
    try {
      const data = await fetcher();
      if (record.requestGeneration !== generation) return;
      onData?.(data);
      publish(record, {
        data,
        status: "success",
        fetchStatus: "idle",
        errorMessage: null,
        errorStatus: null,
        debugErrorMessage: null,
        updatedAt: Date.now(),
      });
    } catch (error) {
      if (record.requestGeneration !== generation) return;
      const info = errorInfo(error, fallback);
      publish(record, {
        status: record.snapshot.data === null ? "error" : "success",
        fetchStatus: "idle",
        ...info,
        debugErrorMessage: __DEV__
          ? error instanceof Error
            ? error.message
            : String(error)
          : null,
      });
    } finally {
      if (record.requestGeneration === generation) record.request = null;
    }
  })();
  record.request = request;

  return request;
}

function supersedeInFlightRequest<T>(record: QueryRecord<T>): void {
  record.requestGeneration += 1;
  record.request = null;
}

export function clearDashboardQueryCache(userId?: string): void {
  if (userId === undefined) {
    activeRecords.clear();
    savedRecords.clear();
    pathwayRecords.clear();
    stepRecords.clear();
    pathwayProgressRecords.clear();
    pathwayProgressEndpointRecords.clear();
    pathwayResourceEndpointRecords.clear();
    pathwayTaskEndpointRecords.clear();
    return;
  }
  activeRecords.delete(userId);
  savedRecords.delete(userId);
}

export async function refreshDashboardQueries(userId: string): Promise<void> {
  const active = getRecord(activeRecords, userId);
  const saved = getRecord(savedRecords, userId);
  await Promise.all([
    loadQuery(
      active,
      () => dashboardApi.getActivePathway(),
      ACTIVE_PATHWAY_ERROR,
      true,
    ),
    loadQuery(
      saved,
      () => dashboardApi.getSavedPathways(),
      SAVED_PATHWAYS_ERROR,
      true,
    ),
  ]);
}

export function updateDashboardActivePathwayCache(
  userId: string,
  activePathway: ActivePathwayResponseDto,
): void {
  const record = getRecord(activeRecords, userId);
  supersedeInFlightRequest(record);
  publish(record, {
    data: activePathway,
    status: "success",
    fetchStatus: "idle",
    errorMessage: null,
    errorStatus: null,
    updatedAt: Date.now(),
  });
}

export function updateDashboardStepCache(
  userId: string,
  stepId: string,
  status: StepProgressStatus,
  progress?: ActivePathwayProgressDto,
): void {
  const activeRecord = getRecord(activeRecords, userId);
  supersedeInFlightRequest(activeRecord);
  const active = activeRecord.snapshot.data;
  if (!active?.career || !active.progress) return;

  const previousStep = active.steps.find((step) => step.id === stepId);
  const wasComplete = previousStep?.status === "COMPLETED";
  const isComplete = status === "COMPLETED";
  const completedDelta = Number(isComplete) - Number(wasComplete);
  const nextProgress =
    progress ??
    {
      ...active.progress,
      completed: Math.max(
        0,
        Math.min(active.progress.total, active.progress.completed + completedDelta),
      ),
      percentage:
        active.progress.total > 0
          ? Math.round(
              (Math.max(
                0,
                Math.min(active.progress.total, active.progress.completed + completedDelta),
              ) /
                active.progress.total) *
                100,
            )
          : 0,
    };

  const stepStatus: ActivePathwayStepStatus =
    status === "COMPLETED" ? "COMPLETED" : "NOT_STARTED";
  const updatedActive = {
    ...active,
    progress: nextProgress,
    steps: active.steps.map((step) =>
      step.id === stepId
        ? { ...step, status: stepStatus }
        : step,
    ),
  };
  publish(activeRecord, {
    data: updatedActive,
    status: "success",
    fetchStatus: "idle",
    errorMessage: null,
    errorStatus: null,
    updatedAt: Date.now(),
  });

  const savedRecord = getRecord(savedRecords, userId);
  supersedeInFlightRequest(savedRecord);
  const saved = savedRecord.snapshot.data;
  if (!saved) return;
  publish(savedRecord, {
    data: saved.map((pathway) =>
      pathway.career.id === active.career?.id
        ? {
            ...pathway,
            progress: {
              completed: nextProgress.completed,
              total: nextProgress.total,
              percentage: nextProgress.percentage,
            },
          }
        : pathway,
    ),
    status: "success",
    fetchStatus: "idle",
    errorMessage: null,
    errorStatus: null,
    updatedAt: Date.now(),
  });
}

export function updateDashboardStartingPointCache(
  userId: string,
  careerId: string,
  progress: ActivePathwayProgressDto,
): void {
  const activeRecord = getRecord(activeRecords, userId);
  supersedeInFlightRequest(activeRecord);
  const active = activeRecord.snapshot.data;
  if (active?.career?.id === careerId) {
    publish(activeRecord, {
      data: { ...active, progress },
      status: "success",
      fetchStatus: "idle",
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
    });
  }

  const savedRecord = getRecord(savedRecords, userId);
  supersedeInFlightRequest(savedRecord);
  const saved = savedRecord.snapshot.data;
  if (!saved) return;
  publish(savedRecord, {
    data: saved.map((pathway) =>
      pathway.career.id === careerId
        ? {
            ...pathway,
            progress: {
              completed: progress.completed,
              total: progress.total,
              percentage: progress.percentage,
            },
          }
        : pathway,
    ),
    status: "success",
    fetchStatus: "idle",
    errorMessage: null,
    errorStatus: null,
    updatedAt: Date.now(),
  });
}

function useDashboardQuery<T>(
  records: Map<string, QueryRecord<T>>,
  userId: string,
  fetcher: () => Promise<T>,
  fallback: string,
  enabled = true,
  onData?: (data: T) => void,
) {
  const record = getRecord(records, userId);
  const snapshot = useSyncExternalStore(
    useCallback((listener) => subscribe(record, listener), [record]),
    useCallback(() => record.snapshot, [record]),
    useCallback(() => record.snapshot, [record]),
  );
  const refresh = useCallback(
    (force = false) => loadQuery(record, fetcher, fallback, force, onData),
    [fallback, fetcher, onData, record],
  );

  useEffect(() => {
    if (!enabled) return;
    void refresh();
  }, [enabled, refresh]);

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      void refresh();
    }, [enabled, refresh]),
  );

  const retry = useCallback(() => refresh(true), [refresh]);
  return { ...snapshot, retry };
}

export function useActivePathway(userId = "anonymous") {
  const fetcher = useCallback(() => dashboardApi.getActivePathway(), []);
  const query = useDashboardQuery(
    activeRecords,
    userId,
    fetcher,
    ACTIVE_PATHWAY_ERROR,
  );
  return { ...query, activePathway: query.data };
}

export function useSavedPathways(userId = "anonymous") {
  const fetcher = useCallback(() => dashboardApi.getSavedPathways(), []);
  const query = useDashboardQuery(
    savedRecords,
    userId,
    fetcher,
    SAVED_PATHWAYS_ERROR,
  );
  return {
    ...query,
    pathways: query.data ?? [],
  };
}

export function usePathwayDetails(pathwayId: string | null) {
  const fetcher = useCallback(
    (): Promise<PathwayMetadataDto | null> => {
      if (!pathwayId) return Promise.resolve(null);
      return dashboardApi.getPathwayDetails(pathwayId);
    },
    [pathwayId],
  );
  const query = useDashboardQuery(
    pathwayRecords,
    pathwayId ?? "no-pathway-selected",
    fetcher,
    "We couldn't load this pathway. Please try again.",
    Boolean(pathwayId),
  );
  if (!pathwayId) {
    return {
      ...query,
      data: null,
      status: "success" as const,
      isPending: false,
      isError: false,
      errorMessage: null,
      errorStatus: null,
    };
  }
  return query;
}

export function usePathwayStepDetails(stepId: string) {
  const fetcher = useCallback(() => dashboardApi.getStepDetails(stepId), [stepId]);
  return useDashboardQuery(
    stepRecords,
    stepId,
    fetcher,
    "We couldn't load this learning step. Please try again.",
  );
}

const PATHWAY_PROGRESS_ERROR = "We couldn't load pathway progress. Please try again.";

export function usePathwayProgress(pathwayId: string | null) {
  const fetcher = useCallback(async (): Promise<PathwayProgressResponseDto> => {
    if (!pathwayId) throw new Error("A pathway is required.");
    return pathwayLearningApi.getProgress(pathwayId);
  }, [pathwayId]);
  const mergeProgress = useCallback((progress: PathwayProgressResponseDto) => {
    if (!pathwayId) return;
    const record = getRecord(pathwayProgressRecords, pathwayId);
    const resources = pathwayResourceEndpointRecords.get(pathwayId)?.snapshot.data ?? record.snapshot.data?.resources ?? { pathwayId, stages: [], optionalPaidCourses: [] };
    const tasks = pathwayTaskEndpointRecords.get(pathwayId)?.snapshot.data ?? record.snapshot.data?.tasks ?? { pathwayId, stages: [] };
    publish(record, { data: { progress, resources, tasks }, status: "success", fetchStatus: "idle", updatedAt: Date.now(), errorMessage: null, errorStatus: null });
  }, [pathwayId]);
  const query = useDashboardQuery(
    pathwayProgressEndpointRecords,
    pathwayId ?? "no-pathway-selected",
    fetcher,
    PATHWAY_PROGRESS_ERROR,
    Boolean(pathwayId),
    mergeProgress,
  );
  if (!pathwayId) {
    return { ...query, data: null, status: "success" as const, isPending: false, isError: false, errorMessage: null, errorStatus: null };
  }
  return query;
}

export function usePathwayResources(pathwayId: string | null, enabled = true) {
  const fetcher = useCallback(async () => {
    if (!pathwayId) throw new Error("A pathway is required.");
    try {
      return await pathwayLearningApi.getResources(pathwayId);
    } catch (error) {
      if (__DEV__) {
        console.error("[pathway-resources] hook error", {
          pathwayId,
          status: error instanceof ApiRequestError ? error.status : null,
          message: error instanceof Error ? error.message : String(error),
          responseBody:
            error instanceof ApiRequestError ? error.responseBody : undefined,
        });
      }
      throw error;
    }
  }, [pathwayId]);
  const mergeResources = useCallback((resources: PathwayResourcesDto) => {
    if (!pathwayId) return;
    const record = getRecord(pathwayProgressRecords, pathwayId);
    const previous = record.snapshot.data;
    const progress = pathwayProgressEndpointRecords.get(pathwayId)?.snapshot.data ?? previous?.progress;
    if (progress) publish(record, { data: { progress, resources, tasks: pathwayTaskEndpointRecords.get(pathwayId)?.snapshot.data ?? previous?.tasks ?? { pathwayId, stages: [] } }, status: "success", fetchStatus: "idle", updatedAt: Date.now() });
  }, [pathwayId]);
  const query = useDashboardQuery(pathwayResourceEndpointRecords, pathwayId ?? "no-pathway-selected", fetcher, "We couldn't load pathway resources. Please try again.", Boolean(pathwayId) && enabled, mergeResources);
  if (!pathwayId) return { ...query, data: null, status: "success" as const, isPending: false, isError: false, errorMessage: null, errorStatus: null };
  return query;
}

export function usePathwayTasks(pathwayId: string | null, enabled = true) {
  const fetcher = useCallback(async () => {
    if (!pathwayId) throw new Error("A pathway is required.");
    return pathwayLearningApi.getTasks(pathwayId);
  }, [pathwayId]);
  const mergeTasks = useCallback((tasks: PathwayTasksDto) => {
    if (!pathwayId) return;
    const record = getRecord(pathwayProgressRecords, pathwayId);
    const previous = record.snapshot.data;
    const progress = pathwayProgressEndpointRecords.get(pathwayId)?.snapshot.data ?? previous?.progress;
    if (progress) publish(record, { data: { progress, resources: pathwayResourceEndpointRecords.get(pathwayId)?.snapshot.data ?? previous?.resources ?? { pathwayId, stages: [], optionalPaidCourses: [] }, tasks }, status: "success", fetchStatus: "idle", updatedAt: Date.now() });
  }, [pathwayId]);
  const query = useDashboardQuery(pathwayTaskEndpointRecords, pathwayId ?? "no-pathway-selected", fetcher, "We couldn't load practice tasks. Please try again.", Boolean(pathwayId) && enabled, mergeTasks);
  if (!pathwayId) return { ...query, data: null, status: "success" as const, isPending: false, isError: false, errorMessage: null, errorStatus: null };
  return query;
}

export function getPathwayProgressSnapshot(pathwayId: string): PathwayProgressScreenDataDto | null {
  return getRecord(pathwayProgressRecords, pathwayId).snapshot.data;
}

export function updatePathwayProgressSnapshot(
  pathwayId: string,
  update: (previous: PathwayProgressScreenDataDto) => PathwayProgressScreenDataDto,
): PathwayProgressScreenDataDto | null {
  const record = getRecord(pathwayProgressRecords, pathwayId);
  const previous = record.snapshot.data;
  if (!previous) return null;
  supersedeInFlightRequest(record);
  const data = update(previous);
  publish(record, {
    data,
    status: "success",
    fetchStatus: "idle",
    errorMessage: null,
    errorStatus: null,
    updatedAt: Date.now(),
  });
  const endpointRecords: [QueryRecord<unknown> | undefined, unknown][] = [
    [pathwayProgressEndpointRecords.get(pathwayId), data.progress],
    [pathwayResourceEndpointRecords.get(pathwayId), data.resources],
    [pathwayTaskEndpointRecords.get(pathwayId), data.tasks],
  ];
  endpointRecords.forEach(([endpoint, value]) => {
    if (endpoint) supersedeInFlightRequest(endpoint);
    if (endpoint?.snapshot.data !== null && endpoint?.snapshot.data !== undefined) publish(endpoint, { data: value, status: "success", fetchStatus: "idle", updatedAt: Date.now(), errorMessage: null, errorStatus: null });
  });
  return previous;
}

export function refreshPathwayProgress(pathwayId: string, kind: "step" | "resource" | "task" = "step"): Promise<void> {
  if (kind === "resource") return loadQuery(getRecord(pathwayResourceEndpointRecords, pathwayId), () => pathwayLearningApi.getResources(pathwayId), "We couldn't load pathway resources. Please try again.", true, (resources) => {
    const record = getRecord(pathwayProgressRecords, pathwayId);
    if (record.snapshot.data) publish(record, { data: { ...record.snapshot.data, resources }, status: "success", updatedAt: Date.now() });
  });
  if (kind === "task") return loadQuery(getRecord(pathwayTaskEndpointRecords, pathwayId), () => pathwayLearningApi.getTasks(pathwayId), "We couldn't load practice tasks. Please try again.", true, (tasks) => {
    const record = getRecord(pathwayProgressRecords, pathwayId);
    if (record.snapshot.data) publish(record, { data: { ...record.snapshot.data, tasks }, status: "success", updatedAt: Date.now() });
  });
  return loadQuery(getRecord(pathwayProgressEndpointRecords, pathwayId), () => pathwayLearningApi.getProgress(pathwayId), PATHWAY_PROGRESS_ERROR, true, (progress) => {
    const record = getRecord(pathwayProgressRecords, pathwayId);
    const resources = pathwayResourceEndpointRecords.get(pathwayId)?.snapshot.data ?? record.snapshot.data?.resources ?? { pathwayId, stages: [], optionalPaidCourses: [] };
    const tasks = pathwayTaskEndpointRecords.get(pathwayId)?.snapshot.data ?? record.snapshot.data?.tasks ?? { pathwayId, stages: [] };
    publish(record, { data: { progress, resources, tasks }, status: "success", updatedAt: Date.now() });
  });
}
