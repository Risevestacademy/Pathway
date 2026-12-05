import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Text } from "react-native";
import type { RootStackParamList } from "@app/navigation/types";
import { useAuth } from "@features/auth/context/AuthContext";
import { AccountScreen } from "../AccountScreen";

jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("@app/assets/icons/cutie.svg", () => () => null);

const Stack = createNativeStackNavigator<RootStackParamList>();

function renderScreen() {
  return render(
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Account" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Account" component={AccountScreen} />
        <Stack.Screen name="Profile">{() => <Text>Profile destination</Text>}</Stack.Screen>
        <Stack.Screen name="ProfileSettings">
          {() => <Text>Settings destination</Text>}
        </Stack.Screen>
        <Stack.Screen name="Feedback">{() => <Text>Feedback destination</Text>}</Stack.Screen>
        <Stack.Screen name="HelpFAQ">{() => <Text>Help destination</Text>}</Stack.Screen>
        <Stack.Screen name="TermsPrivacy">
          {() => <Text>Terms destination</Text>}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe("AccountScreen", () => {
  beforeEach(() => {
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
        },
      },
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
  });

  it("navigates to feedback, help, and policy screens from the account hub", () => {
    let screen = renderScreen();

    fireEvent.press(screen.getByText("Send feedback"));
    expect(screen.getByText("Feedback destination")).toBeTruthy();

    screen.unmount();
    screen = renderScreen();
    fireEvent.press(screen.getByText("Help and FAQs"));
    expect(screen.getByText("Help destination")).toBeTruthy();

    screen.unmount();
    screen = renderScreen();
    fireEvent.press(screen.getByText("Terms and privacy"));
    expect(screen.getByText("Terms destination")).toBeTruthy();
  });
});
