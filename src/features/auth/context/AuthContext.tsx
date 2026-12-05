import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import type { AuthUser, LoginRequest, VerifyEmailRequest } from "../types/auth.types";
import { authSessionManager } from "../services/AuthSessionManager";

export type AuthState =
  | { status: "loading" }
  | { status: "transitioning" }
  | { status: "unauthenticated"; error?: string }
  | { status: "authenticated"; user: AuthUser };

interface AuthContextValue {
  state: AuthState;
  passwordResetEmail: string | null;
  passwordResetOtp: string | null;
  passwordResetCompleted: boolean;
  passwordResetWarning: string | null;
  login(request: LoginRequest): Promise<void>;
  verifyEmail(request: VerifyEmailRequest): Promise<void>;
  signInWithGoogle(): Promise<boolean>;
  updateUser(user: AuthUser): void;
  logout(): Promise<void>;
  clearLocalSession(): Promise<void>;
  markPasswordResetCompleted(): void;
  setPasswordResetWarning(warning: string | null): void;
  clearPasswordResetCompleted(): void;
  setPasswordResetEmail(email: string): void;
  setPasswordResetOtp(otp: string): void;
  clearPasswordResetFlow(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const [passwordResetEmail, setPasswordResetEmailState] = useState<string | null>(null);
  const [passwordResetOtp, setPasswordResetOtpState] = useState<string | null>(null);
  const [passwordResetCompleted, setPasswordResetCompleted] = useState(false);
  const [passwordResetWarning, setPasswordResetWarning] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const synchronizeState = (error?: string) => {
      if (!isMounted) return;
      if (authSessionManager.isSessionTransitioning()) {
        setState({ status: "transitioning" });
        return;
      }
      const user = authSessionManager.getUser();
      if (__DEV__) {
        console.info("[auth-trace] context:synchronize", {
          hasUser: Boolean(user),
          hasError: Boolean(error),
        });
      }
      if (user) {
        setState({ status: "authenticated", user });
      } else {
        setState(error ? { status: "unauthenticated", error } : { status: "unauthenticated" });
      }
    };

    const unsubscribe = authSessionManager.subscribe(() => synchronizeState());

    void authSessionManager
      .restoreSession()
      .then(() => synchronizeState())
      .catch(() => {
        synchronizeState("We couldn't restore your session. Please sign in again.");
      });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback((request: LoginRequest) => authSessionManager.login(request), []);
  const verifyEmail = useCallback(
    (request: VerifyEmailRequest) => authSessionManager.verifyEmail(request),
    [],
  );
  const signInWithGoogle = useCallback(
    () => authSessionManager.signInWithGoogle(),
    [],
  );
  const updateUser = useCallback(
    (user: AuthUser) => authSessionManager.updateUser(user),
    [],
  );
  const logout = useCallback(() => authSessionManager.logout(), []);
  const clearLocalSession = useCallback(
    () => authSessionManager.clearLocalSession(),
    [],
  );
  const markPasswordResetCompleted = useCallback(() => {
    setPasswordResetCompleted(true);
    setPasswordResetWarning(null);
  }, []);
  const clearPasswordResetCompleted = useCallback(() => {
    setPasswordResetCompleted(false);
    setPasswordResetWarning(null);
  }, []);
  const setPasswordResetEmail = useCallback((email: string) => {
    setPasswordResetEmailState(email);
    setPasswordResetOtpState(null);
  }, []);
  const setPasswordResetOtp = useCallback((otp: string) => {
    setPasswordResetOtpState(otp);
  }, []);
  const clearPasswordResetFlow = useCallback(() => {
    setPasswordResetEmailState(null);
    setPasswordResetOtpState(null);
  }, []);

  const value = useMemo(
    () => ({
      state,
      passwordResetEmail,
      passwordResetOtp,
      passwordResetCompleted,
      passwordResetWarning,
      login,
      verifyEmail,
      signInWithGoogle,
      updateUser,
      logout,
      clearLocalSession,
      markPasswordResetCompleted,
      setPasswordResetWarning,
      clearPasswordResetCompleted,
      setPasswordResetEmail,
      setPasswordResetOtp,
      clearPasswordResetFlow,
    }),
    [
      state,
      passwordResetEmail,
      passwordResetOtp,
      passwordResetCompleted,
      passwordResetWarning,
      login,
      verifyEmail,
      signInWithGoogle,
      updateUser,
      logout,
      clearLocalSession,
      markPasswordResetCompleted,
      setPasswordResetWarning,
      clearPasswordResetCompleted,
      setPasswordResetEmail,
      setPasswordResetOtp,
      clearPasswordResetFlow,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside an AuthProvider");
  return context;
}
