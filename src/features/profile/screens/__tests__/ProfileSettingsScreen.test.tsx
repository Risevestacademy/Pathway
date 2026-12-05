import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Text } from "react-native";
import type { RootStackParamList } from "@app/navigation/types";
import { useAuth } from "@features/auth/context/AuthContext";
import { profileApi } from "../../api/profileApi";
import { ProfileSettingsScreen } from "../ProfileSettingsScreen";

jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("../../api/profileApi", () => ({
  profileApi: { updateProfile: jest.fn() },
}));

const Stack = createNativeStackNavigator<RootStackParamList>();
const setPasswordResetEmail = jest.fn();
const updateUser = jest.fn();

function renderScreen() {
  return render(
    <NavigationContainer>
      <Stack.Navigator initialRouteName="ProfileSettings" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="ProfileSettings" component={ProfileSettingsScreen} />
        <Stack.Screen name="ForgotPassword">{() => <Text>Password reset request</Text>}</Stack.Screen>
        <Stack.Screen name="NotificationSettings">
          {() => <Text>Notification preferences</Text>}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe("ProfileSettingsScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useAuth).mockReturnValue({
      state: {
        status: "authenticated",
        user: {
          id: "user-1",
          email: "maya@example.com",
          role: "USER",
          fullName: "Maya Okafor",
          emailVerified: true,
          createdAt: "2026-01-01",
          analyticsEnabled: true,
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
      setPasswordResetEmail,
      setPasswordResetOtp: jest.fn(),
      clearPasswordResetFlow: jest.fn(),
    });
    jest.mocked(profileApi.updateProfile).mockResolvedValue({
      id: "user-1",
      email: "maya@example.com",
      role: "USER",
      fullName: "Maya Okafor",
      emailVerified: true,
      createdAt: "2026-01-01",
      analyticsEnabled: false,
    });
  });

  it("starts the existing password-reset flow for the signed-in email", async () => {
    const { getByText } = renderScreen();

    fireEvent.press(getByText("Change"));

    await waitFor(() => expect(getByText("Password reset request")).toBeTruthy());
    expect(setPasswordResetEmail).toHaveBeenCalledWith("maya@example.com");
  });

  it("persists privacy analytics changes", async () => {
    const { getByRole, getByLabelText } = renderScreen();

    fireEvent.press(getByRole("tab", { name: "Privacy" }));
    fireEvent(getByLabelText("Usage analytics"), "valueChange", false);

    await waitFor(() =>
      expect(profileApi.updateProfile).toHaveBeenCalledWith({ analyticsEnabled: false }),
    );
    expect(updateUser).toHaveBeenCalledWith(
      expect.objectContaining({ analyticsEnabled: false }),
    );
  });
});
