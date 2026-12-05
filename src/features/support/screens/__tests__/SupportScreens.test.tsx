import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Text } from "react-native";
import type { RootStackParamList } from "@app/navigation/types";
import { feedbackApi } from "../../api/feedbackApi";
import { FeedbackScreen } from "../FeedbackScreen";
import { HelpFAQScreen } from "../HelpFAQScreen";
import { TermsPrivacyScreen } from "../TermsPrivacyScreen";

jest.mock("../../api/feedbackApi", () => ({
  feedbackApi: { submit: jest.fn() },
  feedbackCategories: [
    { value: "INCORRECT_CONTENT", label: "Incorrect content" },
    { value: "BROKEN_LINK", label: "Broken link" },
    { value: "USABILITY", label: "Usability" },
    { value: "OTHER", label: "Other" },
  ],
}));

const Stack = createNativeStackNavigator<RootStackParamList>();

function renderFeedbackScreen() {
  return render(
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Feedback" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Feedback" component={FeedbackScreen} />
        <Stack.Screen name="Account">{() => <Text>Account destination</Text>}</Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe("Support screens", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("submits selected feedback category and shows the success state", async () => {
    jest.mocked(feedbackApi.submit).mockResolvedValue({ message: "Feedback received" });
    const { getByLabelText, getByRole, getByText } = renderFeedbackScreen();

    fireEvent.press(getByRole("button", { name: "Broken link" }));
    fireEvent.changeText(getByLabelText("Your feedback"), "This resource link is broken.");
    fireEvent.press(getByRole("button", { name: "Send feedback" }));

    await waitFor(() =>
      expect(feedbackApi.submit).toHaveBeenCalledWith({
        category: "BROKEN_LINK",
        description: "This resource link is broken.",
      }),
    );
    expect(getByText("Thank you for your feedback")).toBeTruthy();
  });

  it("expands FAQ answers and opens the feedback form", () => {
    const { getByText } = render(
      <NavigationContainer>
        <Stack.Navigator initialRouteName="HelpFAQ" screenOptions={{ headerShown: false }}>
          <Stack.Screen name="HelpFAQ" component={HelpFAQScreen} />
          <Stack.Screen name="Feedback" component={FeedbackScreen} />
        </Stack.Navigator>
      </NavigationContainer>,
    );

    fireEvent.press(getByText("How do I change my password?"));
    expect(getByText(/send a password-reset code/i)).toBeTruthy();
    fireEvent.press(getByText("Send feedback"));
    expect(getByText("Tell us what is working and what is not. Your feedback helps us improve Pathway."))
      .toBeTruthy();
  });

  it("switches between privacy policy and terms", () => {
    const { getByRole, getByText } = render(
      <NavigationContainer>
        <Stack.Navigator initialRouteName="TermsPrivacy" screenOptions={{ headerShown: false }}>
          <Stack.Screen name="TermsPrivacy" component={TermsPrivacyScreen} />
        </Stack.Navigator>
      </NavigationContainer>,
    );

    expect(getByText("1. Who is responsible")).toBeTruthy();
    fireEvent.press(getByRole("tab", { name: "Terms of use" }));
    expect(getByText("1. Introduction")).toBeTruthy();
    expect(getByText(/owned by or licensed to RiseVest and are protected/i))
      .toBeTruthy();
  });
});
