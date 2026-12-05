import React from "react";
import { render, waitFor } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Text } from "react-native";
import type { RootStackParamList } from "@app/navigation/types";
import { authApi } from "@features/auth/api/authApi";
import { useAuth } from "@features/auth/context/AuthContext";
import { useOnboardingStore } from "@features/onboarding/store/onboardingStore";
import { profileApi } from "../../api/profileApi";
import { ProfileScreen } from "../ProfileScreen";

jest.mock("@features/auth/api/authApi", () => ({
  authApi: { getCurrentUser: jest.fn() },
}));
jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("@features/onboarding/store/onboardingStore", () => ({
  useOnboardingStore: jest.fn(),
}));
jest.mock("../../api/profileApi", () => ({
  profileApi: {
    getDashboard: jest.fn(),
    getOnboardingOptions: jest.fn(),
  },
}));
jest.mock("@app/assets/icons/cutie.svg", () => () => null);

const Stack = createNativeStackNavigator<RootStackParamList>();
const updateUser = jest.fn();

function renderScreen() {
  return render(
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Profile" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Home">{() => <Text>Home</Text>}</Stack.Screen>
        <Stack.Screen name="Profile" component={ProfileScreen} />
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe("ProfileScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useAuth).mockReturnValue({
      state: {
        status: "authenticated",
        user: {
          id: "user-1",
          email: "maya@example.com",
          role: "USER",
          firstName: "Maya",
          lastName: "Okafor",
          fullName: "Maya Okafor",
          emailVerified: true,
          createdAt: "2026-01-01",
          skills: [{ id: "skill-1", name: "Figma" }],
          careerInterests: [
            { id: "field-1", name: "Product design", slug: "product-design" },
          ],
        },
      },
      passwordResetEmail: null,
      passwordResetOtp: null,
      passwordResetCompleted: false,
      passwordResetWarning: null,
      login: jest.fn(),
      verifyEmail: jest.fn(),
      signInWithGoogle: jest.fn(),
      updateUser,
      logout: jest.fn(),
      clearLocalSession: jest.fn(),
      markPasswordResetCompleted: jest.fn(),
      setPasswordResetWarning: jest.fn(),
      clearPasswordResetCompleted: jest.fn(),
      setPasswordResetEmail: jest.fn(),
      setPasswordResetOtp: jest.fn(),
      clearPasswordResetFlow: jest.fn(),
    });
    jest.mocked(useOnboardingStore).mockReturnValue({
      level: "STUDENT",
      profession: null,
      highestQualification: null,
      fieldOfStudy: null,
      yearsOfWork: null,
      internships: null,
      skills: [],
      interests: [],
      goal: null,
      roadmapTime: null,
      skipped: false,
      selectLevel: jest.fn(),
      setProfession: jest.fn(),
      setHighestQualification: jest.fn(),
      setFieldOfStudy: jest.fn(),
      setYearsOfWork: jest.fn(),
      setInternships: jest.fn(),
      setGoal: jest.fn(),
      setRoadmapTime: jest.fn(),
      addSkill: jest.fn(),
      removeSkill: jest.fn(),
      addInterest: jest.fn(),
      removeInterest: jest.fn(),
      markSkipped: jest.fn(),
      reset: jest.fn(),
    });
    jest.mocked(authApi.getCurrentUser).mockResolvedValue({
      id: "user-1",
      email: "maya@example.com",
      role: "USER",
      firstName: "Maya",
      lastName: "Okafor",
      fullName: "Maya Okafor",
      emailVerified: true,
      createdAt: "2026-01-01",
      skills: [{ id: "skill-1", name: "Figma" }],
      careerInterests: [{ id: "field-1", name: "Product design", slug: "product-design" }],
    });
    jest.mocked(profileApi.getDashboard).mockResolvedValue({
      activePathway: {
        pathwayId: "pathway-1",
        career: {
          id: "career-1",
          title: "Product Designer",
          description: "Design digital products.",
          retired: false,
        },
        progress: {
          completed: 5,
          total: 16,
          percentage: 31,
          nextStepId: "step-6",
          selfReported: false,
        },
      },
    });
    jest.mocked(profileApi.getOnboardingOptions).mockResolvedValue({
      educationLevels: [],
      internshipOptions: [],
      experienceOptions: [],
      skills: [],
      fields: [],
    });
  });

  it("loads the signed-in profile and active pathway", async () => {
    const { getByText } = renderScreen();

    await waitFor(() => expect(getByText("5 of 16 steps complete")).toBeTruthy());
    expect(getByText("Product Designer")).toBeTruthy();
    expect(getByText("5 of 16 steps complete")).toBeTruthy();
    expect(getByText("Figma")).toBeTruthy();
    expect(getByText("Product design")).toBeTruthy();
    expect(updateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: "maya@example.com" }),
    );
  });
});
