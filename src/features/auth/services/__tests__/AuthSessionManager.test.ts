import { ApiRequestError } from "@shared/api/client";
import type { AuthSessionResponse, AuthUser } from "../../types/auth.types";
import { AuthSessionManager, type AuthApiContract } from "../AuthSessionManager";
import type { RefreshTokenStorage } from "../secureTokenStorage";
import { useOnboardingStore } from "@features/onboarding/store/onboardingStore";

const user: AuthUser = {
  id: "user-1",
  email: "ada@example.com",
  role: "user",
  fullName: "Ada Obi",
  emailVerified: true,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const session: AuthSessionResponse = {
  accessToken: "access-1",
  refreshToken: "refresh-1",
  user,
};
const secondUser: AuthUser = {
  ...user,
  id: "user-2",
  email: "grace@example.com",
  fullName: "Grace Hopper",
};
const secondSession: AuthSessionResponse = {
  accessToken: "access-user-2",
  refreshToken: "refresh-user-2",
  user: secondUser,
};

function setup(getGoogleIdToken: () => Promise<string | null> = async () => "google-id-token") {
  const api: jest.Mocked<AuthApiContract> = {
    login: jest.fn(),
    googleSignIn: jest.fn(),
    verifyEmail: jest.fn(),
    refresh: jest.fn(),
    getCurrentUser: jest.fn(),
    logout: jest.fn(),
  };
  const storage: jest.Mocked<RefreshTokenStorage> = {
    getRefreshToken: jest.fn().mockResolvedValue(null),
    setRefreshToken: jest.fn().mockResolvedValue(undefined),
    clearRefreshToken: jest.fn().mockResolvedValue(undefined),
  };
  return {
    api,
    storage,
    manager: new AuthSessionManager(api, storage, getGoogleIdToken),
  };
}

describe("AuthSessionManager", () => {
  it("exchanges a Google ID token and establishes one persisted session", async () => {
    const { api, storage, manager } = setup();
    api.googleSignIn.mockResolvedValue(session);

    await expect(manager.signInWithGoogle()).resolves.toBe(true);

    expect(api.googleSignIn).toHaveBeenCalledWith({ idToken: "google-id-token" });
    expect(storage.setRefreshToken).toHaveBeenCalledWith("refresh-1");
    expect(manager.getAccessToken()).toBe("access-1");
    expect(manager.getUser()).toEqual(user);
  });

  it("treats Google account cancellation as a non-error", async () => {
    const { api, manager } = setup(async () => null);

    await expect(manager.signInWithGoogle()).resolves.toBe(false);
    expect(api.googleSignIn).not.toHaveBeenCalled();
  });

  it("prevents concurrent Google requests from repeating the selector or backend exchange", async () => {
    let resolveIdToken!: (token: string) => void;
    const getGoogleIdToken = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveIdToken = resolve;
        }),
    );
    const { api, manager } = setup(getGoogleIdToken);
    api.googleSignIn.mockResolvedValue(session);

    const first = manager.signInWithGoogle();
    const second = manager.signInWithGoogle();
    resolveIdToken("google-id-token");

    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    expect(getGoogleIdToken).toHaveBeenCalledTimes(1);
    expect(api.googleSignIn).toHaveBeenCalledTimes(1);
  });

  it("propagates backend authentication failures without establishing a session", async () => {
    const { api, storage, manager } = setup();
    api.googleSignIn.mockRejectedValue(new ApiRequestError(401, "Request failed"));

    await expect(manager.signInWithGoogle()).rejects.toThrow("Request failed");
    expect(storage.setRefreshToken).not.toHaveBeenCalled();
    expect(manager.getAccessToken()).toBeNull();
  });

  it("uses the same session establishment for login and email verification", async () => {
    const { api, storage, manager } = setup();
    api.login.mockResolvedValue(session);
    await manager.login({ email: user.email, password: "password" });
    expect(storage.setRefreshToken).toHaveBeenLastCalledWith("refresh-1");
    expect(manager.getUser()).toEqual(user);
    expect(api.getCurrentUser).not.toHaveBeenCalled();

    const secondSession = { ...session, accessToken: "access-2", refreshToken: "refresh-2" };
    api.verifyEmail.mockResolvedValue(secondSession);
    await manager.verifyEmail({ email: user.email, otp: "001234" });
    expect(storage.setRefreshToken).toHaveBeenLastCalledWith("refresh-2");
    expect(manager.getAccessToken()).toBe("access-2");
  });

  it("keeps session establishment in a non-authenticated transition until storage finishes", async () => {
    const { storage, manager } = setup();
    let finishStorage!: () => void;
    storage.setRefreshToken.mockReturnValue(
      new Promise<void>((resolve) => {
        finishStorage = resolve;
      }),
    );
    const observedStates: { user: AuthUser | null; transitioning: boolean }[] = [];
    manager.subscribe(() => {
      observedStates.push({
        user: manager.getUser(),
        transitioning: manager.isSessionTransitioning(),
      });
    });

    const pending = manager.establishSession(session);
    expect(manager.getUser()).toBeNull();
    expect(manager.isSessionTransitioning()).toBe(true);
    expect(observedStates).toEqual([{ user: null, transitioning: true }]);

    finishStorage();
    await pending;

    expect(manager.getUser()).toEqual(user);
    expect(manager.isSessionTransitioning()).toBe(false);
    expect(observedStates[observedStates.length - 1]).toEqual({
      user,
      transitioning: false,
    });
  });

  it("does not establish authentication when refresh-token persistence fails", async () => {
    const { storage, manager } = setup();
    storage.setRefreshToken.mockRejectedValue(new Error("secure store unavailable"));

    await expect(manager.establishSession(session)).rejects.toThrow("secure store unavailable");

    expect(manager.getUser()).toBeNull();
    expect(manager.getAccessToken()).toBeNull();
    expect(manager.isSessionTransitioning()).toBe(false);
    expect(storage.clearRefreshToken).toHaveBeenCalledTimes(1);
  });

  it("ignores a delayed session restoration after a newer login", async () => {
    const { api, storage, manager } = setup();
    let finishRead!: (token: string | null) => void;
    storage.getRefreshToken.mockReturnValue(
      new Promise<string | null>((resolve) => {
        finishRead = resolve;
      }),
    );
    api.login.mockResolvedValue(session);

    const restoration = manager.restoreSession();
    await manager.login({ email: user.email, password: "password" });
    finishRead("stale-refresh-token");

    await expect(restoration).resolves.toBeNull();
    expect(api.refresh).not.toHaveBeenCalled();
    expect(manager.getUser()).toEqual(user);
    expect(storage.setRefreshToken).toHaveBeenLastCalledWith("refresh-1");
  });

  it("loads the current profile when login does not return a usable name", async () => {
    const { api, manager } = setup();
    api.login.mockResolvedValue({
      ...session,
      user: { ...user, fullName: null, firstName: null, lastName: null },
    });
    api.getCurrentUser.mockResolvedValue({
      ...user,
      firstName: "Ada",
      lastName: "Obi",
    });

    await manager.login({ email: user.email, password: "password" });

    expect(api.getCurrentUser).toHaveBeenCalledTimes(1);
    expect(manager.getUser()).toMatchObject({
      fullName: "Ada Obi",
      firstName: "Ada",
      lastName: "Obi",
    });
  });

  it("updates the active user and notifies subscribers", async () => {
    const { manager } = setup();
    await manager.establishSession(session);
    const listener = jest.fn();
    manager.subscribe(listener);
    const updatedUser = { ...user, careerStage: "STUDENT" };

    manager.updateUser(updatedUser);

    expect(manager.getUser()).toEqual(updatedUser);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("restores a session and persists the rotated refresh token", async () => {
    const { api, storage, manager } = setup();
    storage.getRefreshToken.mockResolvedValue("refresh-old");
    api.refresh.mockResolvedValue({
      accessToken: "access-restored",
      refreshToken: "refresh-rotated",
    });
    api.getCurrentUser.mockResolvedValue(user);

    await expect(manager.restoreSession()).resolves.toEqual(user);

    expect(api.refresh).toHaveBeenCalledWith({ refreshToken: "refresh-old" });
    expect(storage.setRefreshToken).toHaveBeenCalledWith("refresh-rotated");
    expect(api.getCurrentUser).toHaveBeenCalledWith("access-restored");
    expect(manager.getAccessToken()).toBe("access-restored");
  });

  it("refreshes expired access tokens and rotates the stored refresh token", async () => {
    const { api, storage, manager } = setup();
    await manager.establishSession(session);
    api.refresh.mockResolvedValue({
      accessToken: "access-2",
      refreshToken: "refresh-2",
    });

    await expect(manager.refreshAccessToken("access-1")).resolves.toBe("access-2");

    expect(api.refresh).toHaveBeenCalledWith({ refreshToken: "refresh-1" });
    expect(storage.setRefreshToken).toHaveBeenLastCalledWith("refresh-2");
  });

  it("serializes concurrent refresh requests into a single token rotation", async () => {
    const { api, manager } = setup();
    await manager.establishSession(session);
    let resolveRefresh!: (value: { accessToken: string; refreshToken: string }) => void;
    api.refresh.mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
    );

    const firstRefresh = manager.refreshAccessToken("access-1");
    const secondRefresh = manager.refreshAccessToken("access-1");
    resolveRefresh({ accessToken: "access-2", refreshToken: "refresh-2" });

    await expect(Promise.all([firstRefresh, secondRefresh])).resolves.toEqual([
      "access-2",
      "access-2",
    ]);
    expect(api.refresh).toHaveBeenCalledTimes(1);
  });

  it("clears local credentials when the refresh token is rejected", async () => {
    const { api, storage, manager } = setup();
    await manager.establishSession(session);
    api.refresh.mockRejectedValue(new ApiRequestError(401, "Request failed"));

    await expect(manager.refreshAccessToken("access-1")).rejects.toThrow();

    expect(manager.getAccessToken()).toBeNull();
    expect(manager.getUser()).toBeNull();
    expect(storage.clearRefreshToken).toHaveBeenCalledTimes(1);
  });

  it("does not commit a delayed refresh after another account signs in", async () => {
    const { api, storage, manager } = setup();
    await manager.establishSession(session);
    let resolveRefresh!: (value: { accessToken: string; refreshToken: string }) => void;
    api.refresh.mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
    );

    const refresh = manager.refreshAccessToken("access-1");
    await manager.establishSession(secondSession);
    resolveRefresh({ accessToken: "late-access", refreshToken: "late-refresh" });

    await expect(refresh).resolves.toBeNull();
    expect(manager.getAccessToken()).toBe("access-user-2");
    expect(manager.getUser()).toEqual(secondUser);
    expect(storage.setRefreshToken).toHaveBeenLastCalledWith("refresh-user-2");
    expect(storage.setRefreshToken).not.toHaveBeenCalledWith("late-refresh");
  });

  it("serializes an already-started refresh-token write ahead of a newer session", async () => {
    const { api, storage, manager } = setup();
    await manager.establishSession(session);
    api.refresh.mockResolvedValue({
      accessToken: "access-2",
      refreshToken: "refresh-2",
    });
    let resolveRefreshWrite!: () => void;
    let markRefreshWriteStarted!: () => void;
    const refreshWriteStarted = new Promise<void>((resolve) => {
      markRefreshWriteStarted = resolve;
    });
    storage.setRefreshToken.mockImplementation((token) => {
      if (token === "refresh-2") {
        markRefreshWriteStarted();
        return new Promise<void>((resolve) => {
          resolveRefreshWrite = resolve;
        });
      }
      return Promise.resolve();
    });

    const refresh = manager.refreshAccessToken("access-1");
    await refreshWriteStarted;
    const signIn = manager.establishSession(secondSession);
    resolveRefreshWrite();

    await expect(refresh).resolves.toBeNull();
    await signIn;
    expect(storage.setRefreshToken).toHaveBeenLastCalledWith("refresh-user-2");
    expect(manager.getAccessToken()).toBe("access-user-2");
  });

  it("does not clear a newer account after a delayed refresh rejection", async () => {
    const { api, storage, manager } = setup();
    await manager.establishSession(session);
    let rejectRefresh!: (error: Error) => void;
    api.refresh.mockReturnValue(
      new Promise((_, reject) => {
        rejectRefresh = reject;
      }),
    );

    const refresh = manager.refreshAccessToken("access-1");
    await manager.establishSession(secondSession);
    rejectRefresh(new ApiRequestError(401, "Request failed"));

    await expect(refresh).rejects.toThrow("Request failed");
    expect(manager.getAccessToken()).toBe("access-user-2");
    expect(manager.getUser()).toEqual(secondUser);
    expect(storage.clearRefreshToken).not.toHaveBeenCalled();
  });

  it("resets onboarding answers when the active account is torn down", async () => {
    const { manager } = setup();
    await manager.establishSession(session);
    useOnboardingStore.getState().setProfession("business_analyst");
    useOnboardingStore.getState().addSkill("SQL");

    await manager.logout();
    await manager.establishSession(secondSession);

    expect(useOnboardingStore.getState().profession).toBeNull();
    expect(useOnboardingStore.getState().skills).toEqual([]);
  });

  it("revokes the backend session and clears local credentials on logout", async () => {
    const { api, storage, manager } = setup();
    await manager.establishSession(session);

    await manager.logout();

    expect(api.logout).toHaveBeenCalledWith({ refreshToken: "refresh-1" });
    expect(storage.clearRefreshToken).toHaveBeenCalledTimes(1);
    expect(manager.getAccessToken()).toBeNull();
    expect(manager.getUser()).toBeNull();
  });

  it("clears local credentials even if backend logout fails", async () => {
    const { api, storage, manager } = setup();
    await manager.establishSession(session);
    api.logout.mockRejectedValue(new Error("offline"));

    await expect(manager.logout()).rejects.toThrow("offline");

    expect(storage.clearRefreshToken).toHaveBeenCalledTimes(1);
    expect(manager.getAccessToken()).toBeNull();
  });

  it("clears the local session immediately and bounds a stuck server logout", async () => {
    const { api, manager } = setup();
    await manager.establishSession(session);
    api.logout.mockReturnValue(new Promise(() => undefined));
    jest.useFakeTimers();

    try {
      const logout = manager.logout().then(
        () => null,
        (error: unknown) => error,
      );
      expect(manager.getAccessToken()).toBeNull();
      expect(manager.getUser()).toBeNull();

      await jest.advanceTimersByTimeAsync(5_000);
      await expect(logout).resolves.toMatchObject({
        message: "Server logout request timed out.",
      });
    } finally {
      jest.useRealTimers();
    }
  });
});
