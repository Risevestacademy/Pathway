import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { NotificationsScreen, NotificationSettingsScreen } from "../screens/NotificationScreens";
import { notificationsApi } from "../api/notificationsApi";
import type { RootStackParamList } from "@app/navigation/types";

jest.mock("../api/notificationsApi", () => ({
  notificationCategories: [
    "ROADMAP_UPDATES",
    "NEW_OPENINGS",
    "FEEDBACK_REPLIES",
    "RESOURCE_LINK_PROBLEMS",
    "LEARNING_REMINDERS",
    "STREAK_NUDGES",
  ],
  notificationsApi: {
    listNotifications: jest.fn(),
    getUnreadCount: jest.fn(),
    markAllRead: jest.fn(),
    markRead: jest.fn(),
    getPreferences: jest.fn(),
    updatePreference: jest.fn(),
  },
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const Stack = createNativeStackNavigator<RootStackParamList>();
const item = {
  id: "notification-1",
  type: "FEEDBACK_REPLIED",
  category: "FEEDBACK_REPLIES" as const,
  title: "We replied to your feedback",
  body: "Our team replied to feedback you sent.",
  isRead: false,
  readAt: null,
  targetType: "FEEDBACK",
  targetId: "feedback-1",
  createdAt: "2026-11-24T09:15:30.123Z",
};
const preferences = {
  ROADMAP_UPDATES: { inAppEnabled: true, emailEnabled: false },
  NEW_OPENINGS: { inAppEnabled: true, emailEnabled: false },
  FEEDBACK_REPLIES: { inAppEnabled: true, emailEnabled: false },
  RESOURCE_LINK_PROBLEMS: { inAppEnabled: true, emailEnabled: false },
  LEARNING_REMINDERS: { inAppEnabled: true, emailEnabled: false },
  STREAK_NUDGES: { inAppEnabled: true, emailEnabled: false },
};

function renderNotifications(
  initialRouteName: "Notifications" | "NotificationSettings" = "Notifications",
) {
  return render(
    <NavigationContainer>
      <Stack.Navigator initialRouteName={initialRouteName} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe("NotificationScreens", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(notificationsApi.listNotifications).mockResolvedValue({
      items: [item],
      nextCursor: null,
    });
    jest.mocked(notificationsApi.getUnreadCount).mockResolvedValue(1);
    jest.mocked(notificationsApi.markRead).mockResolvedValue(undefined);
    jest.mocked(notificationsApi.markAllRead).mockResolvedValue(0);
    jest.mocked(notificationsApi.getPreferences).mockResolvedValue(preferences);
    jest.mocked(notificationsApi.updatePreference).mockResolvedValue({
      inAppEnabled: true,
      emailEnabled: true,
    });
  });

  it("loads the inbox, marks a notification read, and opens settings from the empty state", async () => {
    const { getByTestId, getByText, queryByText } = renderNotifications();

    await waitFor(() => expect(getByText("We replied to your feedback")).toBeTruthy());
    fireEvent.press(getByTestId("notification-notification-1"));
    await waitFor(() => expect(notificationsApi.markRead).toHaveBeenCalledWith("notification-1"));

    jest.mocked(notificationsApi.listNotifications).mockResolvedValue({
      items: [],
      nextCursor: null,
    });
    fireEvent.press(getByTestId("filter-unread"));
    await waitFor(() => expect(getByTestId("notifications-empty")).toBeTruthy());
    expect(queryByText("We replied to your feedback")).toBeNull();
    fireEvent.press(getByText("Notification settings"));
    await waitFor(() => expect(getByTestId("notification-settings-screen")).toBeTruthy());
  });

  it("persists a notification preference change", async () => {
    const { getByLabelText } = renderNotifications("NotificationSettings");

    await waitFor(() => expect(getByLabelText("Email for Roadmap updates")).toBeTruthy());
    fireEvent(getByLabelText("Email for Roadmap updates"), "valueChange", true);

    await waitFor(() =>
      expect(notificationsApi.updatePreference).toHaveBeenCalledWith("ROADMAP_UPDATES", {
        emailEnabled: true,
      }),
    );
  });
});
