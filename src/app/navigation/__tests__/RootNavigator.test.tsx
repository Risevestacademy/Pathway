import React from "react";
import { render, waitFor } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { Text as MockText } from "react-native";
import { useAuth } from "@features/auth/context/AuthContext";
import { readOnboardingCompletion } from "@features/onboarding/services/onboardingCompletion";
import { RootNavigator } from "../RootNavigator";

jest.mock("@features/auth/context/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("@features/onboarding/services/onboardingCompletion", () => ({
  hasCompletedOnboardingInProfile: (user: { careerStage?: string | null; skills?: unknown[] }) =>
    Boolean(user.careerStage && user.skills?.length),
  readOnboardingCompletion: jest.fn(),
  subscribeToOnboardingCompletion: () => () => undefined,
}));
jest.mock("@app/screens/SplashScreen", () => ({
  SplashScreen: () => <MockText>Restoring session</MockText>,
}));

jest.mock("@features/onboarding/screens/CareerLevelScreen", () => ({
  CareerLevelScreen: () => <MockText>CareerLevel destination</MockText>,
}));
jest.mock("@features/onboarding/screens/AboutYouScreen", () => ({
  AboutYouScreen: () => <MockText>AboutYou destination</MockText>,
}));
jest.mock("@features/careers/screens/CatalogueScreen", () => ({
  CatalogueScreen: () => null,
}));
jest.mock("@features/careers/screens/CareerDetailScreen", () => ({
  CareerDetailScreen: () => null,
}));
jest.mock("@features/careers/screens/PathwayScreen", () => ({ PathwayScreen: () => null }));
jest.mock("@features/dashboard/screens/DashboardScreen", () => ({
  DashboardScreen: () => <MockText>Dashboard destination</MockText>,
}));
jest.mock("@features/dashboard/screens/NotificationScreens", () => ({
  NotificationSettingsScreen: () => null,
  NotificationsScreen: () => null,
}));
jest.mock("@features/dashboard/screens/LearningStepScreen", () => ({
  LearningStepScreen: () => null,
}));
jest.mock("@features/dashboard/screens/DashboardSecondaryScreens", () => ({
  OpportunitiesTabScreen: () => null,
  PathwayTabScreen: () => null,
  SavedPathwaysScreen: () => null,
}));
jest.mock("@features/dashboard/screens/OpportunitiesScreen", () => ({
  OpportunityDetailScreen: () => null,
}));
jest.mock("@features/auth/screens/CreateAccountScreen", () => ({
  CreateAccountScreen: () => <MockText>CreateAccount destination</MockText>,
}));
jest.mock("@features/auth/screens/LoginScreen", () => ({
  LoginScreen: () => <MockText>Login destination</MockText>,
}));
jest.mock("@features/auth/screens/VerifyEmailScreen", () => ({
  VerifyEmailScreen: () => null,
}));
jest.mock("@features/auth/screens/ForgotPasswordScreen", () => ({
  ForgotPasswordScreen: () => null,
}));
jest.mock("@features/auth/screens/CheckEmailScreen", () => ({
  CheckEmailScreen: () => null,
}));
jest.mock("@features/auth/screens/ResetPasswordScreen", () => ({
  ResetPasswordScreen: () => null,
}));
jest.mock("@features/auth/screens/ResetSuccessScreen", () => ({
  ResetSuccessScreen: () => null,
}));
jest.mock("@features/profile/screens/AccountScreen", () => ({ AccountScreen: () => null }));
jest.mock("@features/profile/screens/ProfileScreen", () => ({ ProfileScreen: () => null }));
jest.mock("@features/profile/screens/ProfileEditScreen", () => ({
  ProfileEditScreen: () => null,
}));
jest.mock("@features/profile/screens/ProfileSettingsScreen", () => ({
  ProfileSettingsScreen: () => null,
}));
jest.mock("@features/support/screens/FeedbackScreen", () => ({ FeedbackScreen: () => null }));
jest.mock("@features/support/screens/HelpFAQScreen", () => ({ HelpFAQScreen: () => null }));
jest.mock("@features/support/screens/TermsPrivacyScreen", () => ({
  TermsPrivacyScreen: () => null,
}));

const mockUseAuth = jest.mocked(useAuth);
const mockReadCompletion = jest.mocked(readOnboardingCompletion);

const user = {
  id: "account-1",
  email: "user@example.com",
  role: "USER",
  fullName: "Pathway User",
  emailVerified: true,
  createdAt: "2026-01-01T00:00:00.000Z",
};

function renderRoot() {
  return render(
    <NavigationContainer>
      <RootNavigator />
    </NavigationContainer>,
  );
}

function authState(account: typeof user, profile: Record<string, unknown> = {}) {
  mockUseAuth.mockReturnValue({
    state: { status: "authenticated", user: { ...account, ...profile } },
    passwordResetEmail: null,
    passwordResetOtp: null,
    passwordResetCompleted: false,
    passwordResetWarning: null,
    login: jest.fn(),
    verifyEmail: jest.fn(),
    signInWithGoogle: jest.fn(),
    updateUser: jest.fn(),
    logout: jest.fn(),
    clearLocalSession: jest.fn(),
    markPasswordResetCompleted: jest.fn(),
    setPasswordResetWarning: jest.fn(),
    clearPasswordResetCompleted: jest.fn(),
    setPasswordResetEmail: jest.fn(),
    setPasswordResetOtp: jest.fn(),
    clearPasswordResetFlow: jest.fn(),
  });
}

describe("RootNavigator authentication routing", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReadCompletion.mockResolvedValue(false);
  });

  it("keeps an incomplete authenticated account in onboarding", async () => {
    authState(user);
    const screen = renderRoot();

    await waitFor(() =>
      expect(screen.getByText("CareerLevel destination")).toBeTruthy(),
    );
    expect(screen.queryByText("CreateAccount destination")).toBeNull();
  });

  it("opens the dashboard for a completed profile", async () => {
    authState(user, { careerStage: "STUDENT", skills: [{ id: "skill-1", name: "SQL" }] });
    const screen = renderRoot();

    await waitFor(() => expect(screen.getByText("Dashboard destination")).toBeTruthy());
    expect(screen.queryByText("CareerLevel destination")).toBeNull();
  });

  it("restores a skipped account to the dashboard using its account-scoped marker", async () => {
    authState(user, { careerStage: "STUDENT" });
    mockReadCompletion.mockResolvedValue(true);
    const screen = renderRoot();

    await waitFor(() => expect(screen.getByText("Dashboard destination")).toBeTruthy());
    expect(mockReadCompletion).toHaveBeenCalledWith(user.id);
  });
});
