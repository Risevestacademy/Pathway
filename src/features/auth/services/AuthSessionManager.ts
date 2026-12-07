import { ApiRequestError, configureApiAuth } from "@shared/api/client";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { authApi } from "../api/authApi";
import type {
  AuthSessionResponse,
  AuthUser,
  LoginRequest,
  RefreshResponse,
  VerifyEmailRequest,
} from "../types/auth.types";
import { useOnboardingStore } from "@features/onboarding/store/onboardingStore";
import { googleSignInService } from "./googleSignIn";
import { secureTokenStorage, type RefreshTokenStorage } from "./secureTokenStorage";

const LOGOUT_TIMEOUT_MS = 5_000;

export interface AuthApiContract {
  login(request: LoginRequest): Promise<AuthSessionResponse>;
  googleSignIn(request: { idToken: string }): Promise<AuthSessionResponse>;
  verifyEmail(request: VerifyEmailRequest): Promise<AuthSessionResponse>;
  refresh(request: { refreshToken: string }): Promise<RefreshResponse>;
  getCurrentUser(accessToken?: string): Promise<AuthUser>;
  logout(request: { refreshToken: string }): Promise<void>;
}

class StaleSessionError extends Error {}

export class LogoutAndCleanupError extends Error {
  constructor(
    public readonly logoutError: unknown,
    public readonly cleanupError: unknown,
  ) {
    super("Logout and local session cleanup both failed.");
    this.name = "LogoutAndCleanupError";
  }
}

export class SessionPersistenceError extends Error {
  constructor(
    public readonly saveError: unknown,
    public readonly cleanupError: unknown,
  ) {
    super("Session persistence failed and stored credentials could not be cleared.");
    this.name = "SessionPersistenceError";
  }
}

export class AuthSessionManager {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private user: AuthUser | null = null;
  private sessionGeneration = 0;
  private authOperationGeneration = 0;
  private sessionTransitioning = false;
  private readonly accessTokenGenerations = new Map<string, number>();
  private refreshPromise: { generation: number; promise: Promise<string | null> } | null = null;
  private googleSignInPromise: Promise<boolean> | null = null;
  private storageQueue: Promise<void> = Promise.resolve();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly api: AuthApiContract = authApi,
    private readonly storage: RefreshTokenStorage = secureTokenStorage,
    private readonly getGoogleIdToken: () => Promise<string | null> = () =>
      googleSignInService.getIdToken(),
  ) {}

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getUser(): AuthUser | null {
    return this.user;
  }

  isSessionTransitioning(): boolean {
    return this.sessionTransitioning;
  }

  updateUser(user: AuthUser): void {
    if (!this.user || this.user.id !== user.id) {
      throw new Error("Cannot update a user outside the active session.");
    }
    this.user = user;
    this.notifyListeners();
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  getSessionGeneration(): number {
    return this.sessionGeneration;
  }

  isCurrentSession(userId: string, generation: number): boolean {
    return (
      !this.sessionTransitioning &&
      this.sessionGeneration === generation &&
      this.user?.id === userId
    );
  }

  async login(request: LoginRequest): Promise<void> {
    const operationGeneration = ++this.authOperationGeneration;
    const sessionGeneration = this.sessionGeneration;
    const session = await this.api.login(request);
    if (
      operationGeneration !== this.authOperationGeneration ||
      sessionGeneration !== this.sessionGeneration
    ) {
      throw new StaleSessionError();
    }
    if (__DEV__) {
      console.info("[auth-trace] login:api-resolved", {
        hasAccessToken: Boolean(session?.accessToken),
        hasRefreshToken: Boolean(session?.refreshToken),
        hasUser: Boolean(session?.user),
      });
    }
    await this.establishSession(session);
    const generation = this.sessionGeneration;

    if (!this.hasDisplayName(session.user)) {
      try {
        const user = await this.api.getCurrentUser();
        if (this.sessionGeneration !== generation) return;
        this.user = user;
        this.notifyListeners();
      } catch (error) {
        console.error("Could not load the current user profile after login.", error);
      }
    }
  }

  async verifyEmail(request: VerifyEmailRequest): Promise<void> {
    const operationGeneration = ++this.authOperationGeneration;
    const sessionGeneration = this.sessionGeneration;
    const session = await this.api.verifyEmail(request);
    if (
      operationGeneration !== this.authOperationGeneration ||
      sessionGeneration !== this.sessionGeneration
    ) {
      throw new StaleSessionError();
    }
    if (__DEV__) {
      console.info("[auth-trace] verify:api-resolved", {
        hasAccessToken: Boolean(session?.accessToken),
        hasRefreshToken: Boolean(session?.refreshToken),
        hasUser: Boolean(session?.user),
      });
    }
    await this.establishSession(session);
  }

  signInWithGoogle(): Promise<boolean> {
    if (this.googleSignInPromise) return this.googleSignInPromise;

    const pending = this.performGoogleSignIn();
    this.googleSignInPromise = pending;
    void pending
      .finally(() => {
        if (this.googleSignInPromise === pending) this.googleSignInPromise = null;
      })
      .catch(() => undefined);
    return pending;
  }

  async restoreSession(): Promise<AuthUser | null> {
    const generation = this.sessionGeneration;
    const authOperationGeneration = this.authOperationGeneration;
    // Reads must not block a newer login/logout write behind a slow native
    // secure-store read. The generation checks below discard a stale result.
    const storedRefreshToken = await this.storage.getRefreshToken();
    if (
      this.sessionGeneration !== generation ||
      this.authOperationGeneration !== authOperationGeneration
    ) return null;
    if (!storedRefreshToken) {
      await this.clearLocalSessionForGeneration(generation);
      return null;
    }

    try {
      const token = await this.rotateRefreshToken(
        storedRefreshToken,
        generation,
        authOperationGeneration,
      );
      if (this.authOperationGeneration !== authOperationGeneration) return null;
      const user = await this.api.getCurrentUser(token);
      if (
        this.sessionGeneration !== generation ||
        this.authOperationGeneration !== authOperationGeneration
      ) return null;
      this.user = user;
      this.notifyListeners();
      return user;
    } catch (error) {
      if (error instanceof StaleSessionError) return null;
      if (this.isInvalidRefreshError(error)) {
        await this.clearLocalSessionForGeneration(generation);
      }
      throw error;
    }
  }

  async establishSession(session: AuthSessionResponse): Promise<void> {
    if (__DEV__) {
      console.info("[auth-trace] session:establish-start", {
        hasAccessToken: Boolean(session?.accessToken),
        hasRefreshToken: Boolean(session?.refreshToken),
        hasUser: Boolean(session?.user),
      });
    }
    if (!session.accessToken || !session.refreshToken || !session.user) {
      throw new ApiRequestError(0, "Invalid authentication response", "invalid-response");
    }

    const previousUser = this.user;
    this.authOperationGeneration += 1;
    const generation = ++this.sessionGeneration;
    this.sessionTransitioning = true;
    this.refreshPromise = null;
    this.accessToken = null;
    this.refreshToken = null;
    this.user = null;
    this.accessTokenGenerations.clear();
    if (previousUser && previousUser.id !== session.user.id) {
      useOnboardingStore.getState().reset();
    }
    this.notifyListeners();

    if (__DEV__) console.info("[auth-trace] session:persist-start");
    await this.persistRefreshToken(session.refreshToken, generation);
    if (__DEV__) console.info("[auth-trace] session:persist-resolved");
    if (this.sessionGeneration !== generation) throw new StaleSessionError();
    this.accessToken = session.accessToken;
    this.refreshToken = session.refreshToken;
    this.user = session.user;
    this.accessTokenGenerations.set(session.accessToken, generation);
    this.sessionTransitioning = false;
    if (__DEV__) console.info("[auth-trace] session:user-set");
    this.notifyListeners();
  }

  async refreshAccessToken(rejectedAccessToken: string): Promise<string | null> {
    const generation = this.sessionGeneration;
    if (this.accessTokenGenerations.get(rejectedAccessToken) !== generation) return null;
    if (this.accessToken && this.accessToken !== rejectedAccessToken) {
      return this.accessToken;
    }
    if (this.refreshPromise?.generation === generation) return this.refreshPromise.promise;
    if (!this.refreshToken) return null;

    const currentRefreshToken = this.refreshToken;
    const pending = this.rotateRefreshToken(currentRefreshToken, generation).catch(
      async (error: unknown) => {
        if (error instanceof StaleSessionError) return null;
        if (this.isInvalidRefreshError(error)) {
          await this.clearLocalSessionForGeneration(generation);
        }
        throw error;
      },
    );
    this.refreshPromise = { generation, promise: pending };
    void pending
      .finally(() => {
        if (this.refreshPromise?.promise === pending) this.refreshPromise = null;
      })
      .catch(() => undefined);
    return pending;
  }

  async logout(): Promise<void> {
    const generation = this.sessionGeneration;
    this.authOperationGeneration += 1;
    const refreshToken = this.refreshToken;
    const cleanup = this.clearLocalSessionForGeneration(generation);
    const revocation = refreshToken ? this.revokeSession(refreshToken) : Promise.resolve();
    const [cleanupResult, revocationResult] = await Promise.allSettled([cleanup, revocation]);

    try {
      await GoogleSignin.signOut();
    } catch (error) {
      console.warn("Google sign-out failed; continuing app logout.", error);
    }

    if (cleanupResult.status === "rejected" && revocationResult.status === "rejected") {
      throw new LogoutAndCleanupError(revocationResult.reason, cleanupResult.reason);
    }
    if (cleanupResult.status === "rejected") throw cleanupResult.reason;
    if (revocationResult.status === "rejected") throw revocationResult.reason;
  }

  async clearLocalSession(): Promise<void> {
    await this.clearLocalSessionForGeneration(this.sessionGeneration);
  }

  private async performGoogleSignIn(): Promise<boolean> {
    const operationGeneration = ++this.authOperationGeneration;
    const sessionGeneration = this.sessionGeneration;
    const idToken = await this.getGoogleIdToken();
    if (!idToken) return false;
    const session = await this.api.googleSignIn({ idToken });
    if (
      operationGeneration !== this.authOperationGeneration ||
      sessionGeneration !== this.sessionGeneration
    ) throw new StaleSessionError();
    await this.establishSession(session);
    return true;
  }

  private async rotateRefreshToken(
    refreshToken: string,
    generation: number,
    authOperationGeneration?: number,
  ): Promise<string> {
    const response = await this.api.refresh({ refreshToken });
    if (!response.accessToken || !response.refreshToken) {
      throw new ApiRequestError(0, "Invalid refresh response", "invalid-response");
    }
    if (
      this.sessionGeneration !== generation ||
      (authOperationGeneration !== undefined &&
        this.authOperationGeneration !== authOperationGeneration)
    ) throw new StaleSessionError();
    await this.persistRefreshToken(response.refreshToken, generation, authOperationGeneration);
    if (
      this.sessionGeneration !== generation ||
      (authOperationGeneration !== undefined &&
        this.authOperationGeneration !== authOperationGeneration)
    ) throw new StaleSessionError();
    this.accessToken = response.accessToken;
    this.refreshToken = response.refreshToken;
    this.accessTokenGenerations.set(response.accessToken, generation);
    return response.accessToken;
  }

  private async persistRefreshToken(
    token: string,
    generation: number,
    authOperationGeneration?: number,
  ): Promise<void> {
    try {
      await this.runStorageOperation(async () => {
        if (
          this.sessionGeneration !== generation ||
          (authOperationGeneration !== undefined &&
            this.authOperationGeneration !== authOperationGeneration)
        ) throw new StaleSessionError();
        await this.storage.setRefreshToken(token);
      });
    } catch (saveError) {
      if (saveError instanceof StaleSessionError) throw saveError;
      if (__DEV__) {
        console.warn(
          "[auth-trace] session:persist-failed",
          saveError instanceof Error ? { name: saveError.name } : { type: typeof saveError },
        );
      }
      const cleanupGeneration = this.invalidateSession(generation);
      if (cleanupGeneration === null) throw new StaleSessionError();
      try {
        await this.runStorageOperation(async () => {
          if (this.sessionGeneration !== cleanupGeneration) return;
          await this.storage.clearRefreshToken();
        });
      } catch (cleanupError) {
        throw new SessionPersistenceError(saveError, cleanupError);
      }
      throw saveError;
    }
  }

  private async clearLocalSessionForGeneration(generation: number): Promise<void> {
    const cleanupGeneration = this.invalidateSession(generation);
    if (cleanupGeneration === null) return;
    await this.runStorageOperation(async () => {
      if (this.sessionGeneration !== cleanupGeneration) return;
      await this.storage.clearRefreshToken();
    });
  }

  private invalidateSession(generation: number): number | null {
    if (this.sessionGeneration !== generation) return null;
    const nextGeneration = ++this.sessionGeneration;
    this.refreshPromise = null;
    this.accessToken = null;
    this.refreshToken = null;
    this.user = null;
    this.sessionTransitioning = false;
    this.accessTokenGenerations.clear();
    useOnboardingStore.getState().reset();
    this.notifyListeners();
    return nextGeneration;
  }

  private runStorageOperation<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.storageQueue.then(operation, operation);
    this.storageQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async revokeSession(refreshToken: string): Promise<void> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        this.api.logout({ refreshToken }),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Server logout request timed out.")),
            LOGOUT_TIMEOUT_MS,
          );
        }),
      ]);
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
    }
  }

  private isInvalidRefreshError(error: unknown): boolean {
    return error instanceof ApiRequestError && (error.status === 401 || error.status === 403);
  }

  private hasDisplayName(user: AuthUser): boolean {
    return Boolean(user.fullName?.trim() || user.firstName?.trim() || user.lastName?.trim());
  }

  private notifyListeners(): void {
    if (__DEV__) {
      console.info("[auth-trace] session:notify-listeners", {
        hasUser: Boolean(this.user),
        listenerCount: this.listeners.size,
      });
    }
    this.listeners.forEach((listener) => listener());
  }
}

export const authSessionManager = new AuthSessionManager();

configureApiAuth({
  getAccessToken: () => authSessionManager.getAccessToken(),
  getSessionGeneration: () => authSessionManager.getSessionGeneration(),
  refreshAccessToken: (rejectedAccessToken) =>
    authSessionManager.refreshAccessToken(rejectedAccessToken),
});
