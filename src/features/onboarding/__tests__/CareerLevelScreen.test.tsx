import React from "react";
import { Text } from "react-native";
import * as SecureStore from "expo-secure-store";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { CareerLevelScreen } from "../screens/CareerLevelScreen";
import { AboutYouScreen } from "../screens/AboutYouScreen";
import { useOnboardingStore } from "../store/onboardingStore";
import type { RootStackParamList } from "@app/navigation/types";
import { profileApi } from "@features/profile/api/profileApi";
import { authApi } from "@features/auth/api/authApi";
import { skillsAssessmentApi } from "@features/dashboard/api/skillsAssessmentApi";
const mockIsCurrentSession = jest.fn();

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@features/auth/services/AuthSessionManager", () => ({
  authSessionManager: {
    getSessionGeneration: () => 1,
    isCurrentSession: (...args: unknown[]) => mockIsCurrentSession(...args),
  },
}));

jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: () => ({
    state: {
      status: "authenticated",
      user: { id: "user-1", analyticsEnabled: true },
    },
    updateUser: jest.fn(),
  }),
}));
jest.mock("@features/profile/api/profileApi", () => ({
  profileApi: {
    updateProfile: jest.fn().mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      role: "USER",
      fullName: "Pathway User",
      emailVerified: true,
      createdAt: "2026-01-01",
    }),
    getOnboardingOptions: jest.fn().mockResolvedValue({
      educationLevels: [],
      internshipOptions: [],
      experienceOptions: [],
      skills: [{ id: "skill-1", name: "Problem-solving", description: "" }],
      fields: [],
    }),
    getFields: jest.fn(),
    getDashboard: jest.fn(),
    uploadAvatar: jest.fn(),
  },
}));
jest.mock("@features/dashboard/api/skillsAssessmentApi", () => ({
  skillsAssessmentApi: { replaceMySkills: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock("@features/auth/api/authApi", () => ({
  authApi: {
    getCurrentUser: jest.fn().mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      role: "USER",
      fullName: "Pathway User",
      emailVerified: true,
      createdAt: "2026-01-01",
    }),
  },
}));
jest.mock("@app/assets/icons/onboard.svg", () => () => null);
jest.mock("posthog-react-native", () => ({
  usePostHog: () => ({
    capture: jest.fn(),
    logger: { info: jest.fn(), error: jest.fn() },
  }),
}));

const Stack = createNativeStackNavigator<RootStackParamList>();

function renderFlow() {
  return render(
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="CareerLevel" component={CareerLevelScreen} />
        <Stack.Screen name="AboutYou" component={AboutYouScreen} />
        <Stack.Screen name="Home">{() => <Text>Home</Text>}</Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe("CareerLevelScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsCurrentSession.mockReturnValue(true);
    useOnboardingStore.getState().reset();
  });

  it("Continue is disabled until a level is selected", async () => {
    const { getByTestId } = renderFlow();
    const button = getByTestId("continue-button");
    expect(button.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(getByTestId("level-RECENT_GRAD"));
    await waitFor(() =>
      expect(getByTestId("continue-button").props.accessibilityState.disabled).toBe(false),
    );
  });

  it("marks the selected card and allows changing selection", async () => {
    const { getByTestId } = renderFlow();
    fireEvent.press(getByTestId("level-STUDENT"));
    expect(getByTestId("level-STUDENT").props.accessibilityState.selected).toBe(true);
    fireEvent.press(getByTestId("level-EARLY_CAREER"));
    expect(getByTestId("level-EARLY_CAREER").props.accessibilityState.selected).toBe(true);
    expect(getByTestId("level-STUDENT").props.accessibilityState.selected).toBe(false);
  });

  it("Continue navigates to Step 2 and the selection is preserved", async () => {
    const { getAllByText, getByTestId, getByText } = renderFlow();
    fireEvent.press(getByTestId("level-RECENT_GRAD"));
    fireEvent.press(getByTestId("continue-button"));
    await waitFor(() => expect(getByText("2/3")).toBeTruthy());
    expect(getAllByText("Tell us a bit more...")).toHaveLength(2);
    expect(useOnboardingStore.getState().level).toBe("RECENT_GRAD");
    expect(profileApi.updateProfile).toHaveBeenCalledWith({ careerStage: "RECENT_GRAD" });
  });

  it("loads skills and allows the user to select them", async () => {
    const { getByTestId } = renderFlow();
    fireEvent.press(getByTestId("level-STUDENT"));
    fireEvent.press(getByTestId("continue-button"));

    const skill = await waitFor(() => getByTestId("skill-skill-1"));
    fireEvent.press(skill);

    expect(skill.props.accessibilityState.checked).toBe(true);
    expect(useOnboardingStore.getState().skills).toEqual(["Problem-solving"]);
  });

  it("persists onboarding answers before opening Home", async () => {
    const { getByTestId } = renderFlow();
    fireEvent.press(getByTestId("level-STUDENT"));
    fireEvent.press(getByTestId("continue-button"));
    const skill = await waitFor(() => getByTestId("skill-skill-1"));
    fireEvent.press(skill);
    fireEvent.press(getByTestId("show-careers-button"));

    await waitFor(() => expect(authApi.getCurrentUser).toHaveBeenCalled());
    expect(profileApi.getOnboardingOptions).toHaveBeenCalled();
    expect(profileApi.updateProfile).toHaveBeenLastCalledWith({
      careerStage: "STUDENT",
    });
    expect(skillsAssessmentApi.replaceMySkills).toHaveBeenCalledWith(["skill-1"]);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      "pathway.onboarding-complete.v1.75-73-65-72-2d-31",
      "complete",
    );
  });

  it("persists completion when optional onboarding is skipped", async () => {
    const { getByTestId, getByText } = renderFlow();
    fireEvent.press(getByTestId("level-STUDENT"));
    fireEvent.press(getByTestId("continue-button"));
    await waitFor(() => expect(getByTestId("skip-button")).toBeTruthy());

    fireEvent.press(getByTestId("skip-button"));

    await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalled());
    expect(getByText("Home")).toBeTruthy();
  });

  it("allows selecting one of the available professions", async () => {
    const { getByTestId } = renderFlow();
    fireEvent.press(getByTestId("level-STUDENT"));
    fireEvent.press(getByTestId("continue-button"));

    await waitFor(() => expect(getByTestId("profession-select")).toBeTruthy());
    fireEvent.press(getByTestId("profession-select"));
    fireEvent.press(getByTestId("profession-select-option-business_analyst"));

    expect(useOnboardingStore.getState().profession).toBe("business_analyst");
  });
});
