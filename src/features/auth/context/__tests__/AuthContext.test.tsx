import React from "react";
import { act, render, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";
import type { AuthUser } from "../../types/auth.types";
import { AuthProvider, useAuth } from "../AuthContext";

const mockSubscribe = jest.fn();
const mockGetUser = jest.fn();
const mockRestoreSession = jest.fn();
const mockIsSessionTransitioning = jest.fn();

jest.mock("../../services/AuthSessionManager", () => ({
  authSessionManager: {
    subscribe: (listener: () => void) => mockSubscribe(listener),
    getUser: () => mockGetUser(),
    isSessionTransitioning: () => mockIsSessionTransitioning(),
    restoreSession: () => mockRestoreSession(),
  },
}));

const user: AuthUser = {
  id: "user-1",
  email: "ada@example.com",
  role: "USER",
  fullName: "Ada Obi",
  emailVerified: true,
  createdAt: "2026-01-01T00:00:00.000Z",
};

function AuthStateProbe() {
  const { state } = useAuth();
  return (
    <Text>
      {state.status}
      {state.status === "authenticated" ? `:${state.user.email}` : ""}
      {state.status === "unauthenticated" && state.error ? `:${state.error}` : ""}
    </Text>
  );
}

describe("AuthProvider", () => {
  let notifyAuthListeners: (() => void) | undefined;

  beforeEach(() => {
    notifyAuthListeners = undefined;
    mockSubscribe.mockImplementation((listener: () => void) => {
      notifyAuthListeners = listener;
      return jest.fn();
    });
    mockGetUser.mockReturnValue(null);
    mockRestoreSession.mockReset();
    mockRestoreSession.mockResolvedValue(null);
    mockIsSessionTransitioning.mockReturnValue(false);
  });

  it("does not let a late empty restore overwrite a newly authenticated session", async () => {
    let resolveRestore!: (restoredUser: AuthUser | null) => void;
    mockRestoreSession.mockReturnValue(
      new Promise<AuthUser | null>((resolve) => {
        resolveRestore = resolve;
      }),
    );

    const { getByText } = render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>,
    );

    mockGetUser.mockReturnValue(user);
    act(() => notifyAuthListeners?.());
    expect(getByText("authenticated:ada@example.com")).toBeTruthy();

    await act(async () => {
      resolveRestore(null);
    });

    expect(getByText("authenticated:ada@example.com")).toBeTruthy();
  });

  it("does not let a late restore failure replace a newly authenticated session", async () => {
    let rejectRestore!: (error: Error) => void;
    mockRestoreSession.mockReturnValue(
      new Promise<AuthUser | null>((_resolve, reject) => {
        rejectRestore = reject;
      }),
    );

    const { getByText, queryByText } = render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>,
    );

    mockGetUser.mockReturnValue(user);
    act(() => notifyAuthListeners?.());
    expect(getByText("authenticated:ada@example.com")).toBeTruthy();

    await act(async () => {
      rejectRestore(new Error("Restore failed"));
    });

    await waitFor(() => expect(getByText("authenticated:ada@example.com")).toBeTruthy());
    expect(queryByText(/couldn't restore your session/)).toBeNull();
  });

  it("keeps authentication in a loading transition while credentials are being persisted", async () => {
    mockRestoreSession.mockResolvedValue(null);
    const { getByText, queryByText } = render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>,
    );
    await waitFor(() => expect(getByText("unauthenticated")).toBeTruthy());

    mockIsSessionTransitioning.mockReturnValue(true);
    act(() => notifyAuthListeners?.());
    expect(getByText("transitioning")).toBeTruthy();
    expect(queryByText("unauthenticated")).toBeNull();

    mockIsSessionTransitioning.mockReturnValue(false);
    mockGetUser.mockReturnValue(user);
    act(() => notifyAuthListeners?.());
    expect(getByText("authenticated:ada@example.com")).toBeTruthy();
  });
});
