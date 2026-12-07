import { config } from "@app/config/env";

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly kind: "network" | "http" | "invalid-response" = "http",
    public readonly responseBody?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  headers?: Record<string, string>;
  body?: unknown;
  requiresAuth?: boolean;
  optionalAuth?: boolean;
}

export interface ApiAuthTransport {
  getAccessToken(): string | null;
  getSessionGeneration?(): number;
  refreshAccessToken(rejectedAccessToken: string): Promise<string | null>;
}

let apiAuthTransport: ApiAuthTransport | null = null;

export function configureApiAuth(transport: ApiAuthTransport | null): void {
  apiAuthTransport = transport;
}

export function apiRequest(path: string, options?: ApiRequestOptions): Promise<void>;
export function apiRequest<T>(path: string, options?: ApiRequestOptions): Promise<T>;
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T | void> {
  const url = `${config.apiBaseUrl.replace(/\/$/, "")}${path}`;
  const baseHeaders = {
    Accept: "application/json",
    ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
    ...options.headers,
  };
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  const explicitAuthorization = options.headers?.Authorization;
  const explicitToken = explicitAuthorization?.startsWith("Bearer ")
    ? explicitAuthorization.slice("Bearer ".length)
    : null;
  const authTransport = apiAuthTransport;
  const accessToken =
    options.requiresAuth || options.optionalAuth
      ? (authTransport?.getAccessToken() ?? explicitToken)
      : null;
  const sessionGeneration = authTransport?.getSessionGeneration?.();

  if (options.requiresAuth && !accessToken) {
    throw new ApiRequestError(401, "Authentication required");
  }

  const send = async (token: string | null): Promise<Response> => {
    try {
      return await fetch(url, {
        method: options.method ?? "GET",
        headers: {
          ...baseHeaders,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body }),
      });
    } catch {
      throw new ApiRequestError(0, "Network request failed", "network");
    }
  };

  let response = await send(accessToken);
  const isPathwayResourcesRequest =
    /^\/api\/v1\/pathways\/[^/]+\/resources$/.test(path);
  const logPathwayResourcesResponse = (result: Response) => {
    if (__DEV__ && isPathwayResourcesRequest) {
      console.info("[pathway-resources] HTTP response", {
        url,
        status: result.status,
      });
    }
  };
  const makeHttpError = async (
    result: Response,
    message = "Request failed",
  ): Promise<ApiRequestError> => {
    const responseBody = __DEV__ ? await result.text() : undefined;
    if (__DEV__ && isPathwayResourcesRequest) {
      console.error("[pathway-resources] HTTP error body", {
        url,
        status: result.status,
        body: responseBody,
      });
    }
    return new ApiRequestError(result.status, message, "http", responseBody);
  };
  logPathwayResourcesResponse(response);
  const isAuthSessionRequest =
    path === "/api/v1/auth/login" || path === "/api/v1/auth/verify-email";
  if (__DEV__ && isAuthSessionRequest) {
    console.info("[auth-trace] api:response", {
      path,
      status: response.status,
      ok: response.ok,
    });
  }
  if (options.requiresAuth && response.status === 401 && accessToken && authTransport) {
    if (
      sessionGeneration !== undefined &&
      authTransport.getSessionGeneration?.() !== sessionGeneration
    ) {
      throw await makeHttpError(response, "Authentication required");
    }
    const refreshedToken = await authTransport.refreshAccessToken(accessToken);
    if (!refreshedToken) {
      throw await makeHttpError(response, "Authentication required");
    }
    if (
      sessionGeneration !== undefined &&
      authTransport.getSessionGeneration?.() !== sessionGeneration
    ) {
      throw await makeHttpError(response, "Authentication required");
    }
    response = await send(refreshedToken);
    logPathwayResourcesResponse(response);
  }

  if (!response.ok) {
    throw await makeHttpError(response);
  }

  if (response.status === 204) {
    return;
  }

  try {
    const data: unknown = await response.json();
    if (__DEV__ && isAuthSessionRequest) {
      console.info("[auth-trace] api:json-parsed", {
        path,
        topLevelKeys:
          typeof data === "object" && data !== null ? Object.keys(data) : [],
      });
    }
    return data as T;
  } catch {
    throw new ApiRequestError(response.status, "Invalid server response", "invalid-response");
  }
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path);
}
