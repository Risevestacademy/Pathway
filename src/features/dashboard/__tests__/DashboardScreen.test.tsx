import React from "react";
import { fireEvent, render, waitFor, within } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Pressable, Text } from "react-native";
import { DashboardScreen } from "../screens/DashboardScreen";
import { useActivePathway, useSavedPathways } from "../hooks/useDashboardQueries";
import { useAuth } from "@features/auth/context/AuthContext";
import { useSavedCareers } from "@features/careers/store/savedCareersStore";
import { useXpTotal } from "../store/xpStore";
import { useUserActivity } from "../store/activityStore";
import type { RootStackParamList } from "@app/navigation/types";

jest.mock("../hooks/useDashboardQueries", () => ({
  useActivePathway: jest.fn(),
  useSavedPathways: jest.fn(),
}));
jest.mock("../api/notificationsApi", () => ({
  notificationsApi: {
    getUnreadCount: jest.fn().mockReturnValue(new Promise<number>(() => {})),
  },
}));
jest.mock("@features/careers/store/savedCareersStore", () => ({
  useSavedCareers: jest.fn(),
}));
jest.mock("../store/xpStore", () => ({
  GOAL_ACTION_REWARD_XP: {
    "explore-pathway": 10,
    "start-pathway": 15,
    "start-lesson": 5,
    "complete-lesson": 20,
    "save-career": 5,
    "quiz-submission": 0,
  },
  useXpTotal: jest.fn(),
}));
jest.mock("../store/activityStore", () => ({
  useUserActivity: jest.fn(),
}));
jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("@app/assets/icons/dashboard.svg", () => () => null);
jest.mock("@app/assets/icons/folder.svg", () => () => null);
jest.mock("@app/assets/icons/inactive.svg", () => () => null);
jest.mock("@app/assets/icons/lanes.svg", () => () => null);
jest.mock("@app/assets/icons/pathways.svg", () => () => null);
jest.mock("@app/assets/icons/cutie.svg", () => () => null);
jest.mock("@app/assets/icons/flame.svg", () => () => null);
jest.mock("@app/assets/icons/xpicon.svg", () => () => null);
jest.mock("@app/assets/icons/goodstart.svg", () => () => null);
jest.mock("@app/assets/icons/nicework.svg", () => () => null);
jest.mock("@app/assets/icons/fullmark.svg", () => () => null);
jest.mock("@app/assets/icons/notifs.svg", () => () => null);
jest.mock("@app/assets/icons/onehome.svg", () => () => null);
jest.mock("@app/assets/icons/onebin.svg", () => () => null);
jest.mock("@app/assets/icons/postsign.svg", () => () => null);
jest.mock("@app/assets/icons/onebrief.svg", () => () => null);
jest.mock("@app/assets/icons/oneheart.svg", () => () => null);

const Stack = createNativeStackNavigator<RootStackParamList>();
const mockUseActivePathway = jest.mocked(useActivePathway);
const mockUseSavedPathways = jest.mocked(useSavedPathways);
const mockUseSavedCareers = jest.mocked(useSavedCareers);
const mockUseXpTotal = jest.mocked(useXpTotal);
const mockUseUserActivity = jest.mocked(useUserActivity);
const mockUseAuth = jest.mocked(useAuth);

function renderDashboard() {
  return render(
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Home" component={DashboardScreen} />
        <Stack.Screen name="Account">{() => <Text>Account destination</Text>}</Stack.Screen>
        <Stack.Screen name="Notifications">
          {() => <Text>Notifications destination</Text>}
        </Stack.Screen>
        <Stack.Screen name="NotificationSettings">
          {() => <Text>Notification settings destination</Text>}
        </Stack.Screen>
        <Stack.Screen name="Catalogue">
          {({ navigation }) => (
            <>
              <Text>Explore destination</Text>
              <Pressable onPress={() => navigation.navigate("Home")}>
                <Text>Back Home</Text>
              </Pressable>
            </>
          )}
        </Stack.Screen>
        <Stack.Screen name="PathwayTab">{() => <Text>Pathway destination</Text>}</Stack.Screen>
        <Stack.Screen name="Opportunities">
          {() => <Text>Opportunities destination</Text>}
        </Stack.Screen>
        <Stack.Screen name="Saved">{() => <Text>Saved destination</Text>}</Stack.Screen>
        <Stack.Screen name="Pathway">{() => <Text>Roadmap destination</Text>}</Stack.Screen>
        <Stack.Screen name="LearningStep">
          {({ route }) => <Text>Learning step {route.params.stepId}</Text>}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe("DashboardScreen", () => {
  const previousFixture = process.env.EXPO_PUBLIC_DASHBOARD_FIXTURE;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_DASHBOARD_FIXTURE = "";
    mockUseUserActivity.mockReturnValue({
      dailyCounts: {},
      startedPathwayIds: [],
      recentQuizEventIds: [],
      status: "success",
      errorMessage: null,
      load: jest.fn(),
      retry: jest.fn(),
      record: jest.fn(),
    });
    mockUseXpTotal.mockReturnValue({
      total: 0,
      awardedQuizIds: [],
      earnedQuizTiers: [],
      goalCompletionsByDay: {},
      awardedGoalKeys: [],
      status: "success",
      errorMessage: null,
      load: jest.fn(),
      retry: jest.fn(),
      recordResult: jest.fn(),
      recordGoalAction: jest.fn(),
    });
    mockUseAuth.mockReturnValue({
      state: {
        status: "authenticated",
        user: {
          id: "user-1",
          email: "maya@example.com",
          role: "user",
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
    mockUseActivePathway.mockReturnValue({
      activePathway: { career: null, pathway: null, progress: null, steps: [] },
      data: { career: null, pathway: null, progress: null, steps: [] },
      status: "success",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: false,
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
      retry: jest.fn(),
    });
    mockUseSavedPathways.mockReturnValue({
      pathways: [],
      data: [],
      status: "success",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: false,
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
      retry: jest.fn(),
    });
    mockUseSavedCareers.mockReturnValue({
      careers: [],
      status: "success",
      errorMessage: null,
      mutationError: null,
      isSaving: false,
      load: jest.fn(),
      toggle: jest.fn(),
    });
  });

  afterAll(() => {
    if (previousFixture === undefined) delete process.env.EXPO_PUBLIC_DASHBOARD_FIXTURE;
    else process.env.EXPO_PUBLIC_DASHBOARD_FIXTURE = previousFixture;
  });

  it("renders the new-user dashboard only after the pathway query succeeds", () => {
    const { getAllByText, getByTestId, getByText, queryByTestId } = renderDashboard();

    expect(getByTestId("dashboard-hero-card")).toBeTruthy();
    expect(getByText("Your pathway\nstarts here!")).toBeTruthy();
    expect(getByText("Today's Goals")).toBeTruthy();
    expect(getByText("Explore a pathway")).toBeTruthy();
    expect(getByText("No projects yet")).toBeTruthy();
    expect(within(getByTestId("pathways-stat")).getByText("0")).toBeTruthy();
    expect(getAllByText("0").length).toBeGreaterThan(0);
    expect(queryByTestId("dashboard-hero-card")).toBeTruthy();
  });

  it("uses recorded goal actions for completion and opens the relevant destination", () => {
    const today = new Date();
    const todayKey = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");
    mockUseXpTotal.mockReturnValue({
      total: 10,
      awardedQuizIds: [],
      earnedQuizTiers: [],
      goalCompletionsByDay: { [todayKey]: ["explore-pathway"] },
      awardedGoalKeys: [`daily:explore-pathway:${todayKey}`],
      status: "success",
      errorMessage: null,
      load: jest.fn(),
      retry: jest.fn(),
      recordResult: jest.fn(),
      recordGoalAction: jest.fn(),
    });

    const { getByTestId, getByText } = renderDashboard();

    expect(getByTestId("goal-explore-pathway").props.accessibilityValue).toEqual({
      text: "Completed today",
    });
    fireEvent.press(getByTestId("goal-start-pathway"));
    expect(getByText("Explore destination")).toBeTruthy();
  });

  it("counts completed pathways in the Lanes Completed card", () => {
    const pathways = [
      {
        career: { id: "career-done", slug: "done", title: "Completed", retired: false },
        isActive: true,
        progress: { completed: 4, total: 4, percentage: 100 },
      },
      {
        career: { id: "career-progress", slug: "progress", title: "In progress", retired: false },
        isActive: false,
        progress: { completed: 3, total: 5, percentage: 60 },
      },
      {
        career: { id: "career-empty", slug: "empty", title: "No steps", retired: false },
        isActive: false,
        progress: { completed: 0, total: 0, percentage: 0 },
      },
    ];
    mockUseSavedPathways.mockReturnValue({
      pathways,
      data: pathways,
      status: "success",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: false,
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
      retry: jest.fn(),
    });

    const { getByTestId } = renderDashboard();

    expect(within(getByTestId("lanes-stat")).getByText("1")).toBeTruthy();
  });

  it("shows accumulated XP beside the dashboard XP icon", () => {
    mockUseXpTotal.mockReturnValue({
      total: 50,
      awardedQuizIds: ["quiz-1", "quiz-2"],
      earnedQuizTiers: [],
      goalCompletionsByDay: {},
      awardedGoalKeys: [],
      status: "success",
      errorMessage: null,
      load: jest.fn(),
      retry: jest.fn(),
      recordResult: jest.fn(),
      recordGoalAction: jest.fn(),
    });

    const { getByText } = renderDashboard();

    expect(getByText("50 XP")).toBeTruthy();
  });

  it("shows a Good Start trophy after the user earns that quiz result", () => {
    mockUseXpTotal.mockReturnValue({
      total: 0,
      awardedQuizIds: [],
      earnedQuizTiers: ["good"],
      goalCompletionsByDay: {},
      awardedGoalKeys: [],
      status: "success",
      errorMessage: null,
      load: jest.fn(),
      retry: jest.fn(),
      recordResult: jest.fn(),
      recordGoalAction: jest.fn(),
    });

    const { getByTestId } = renderDashboard();
    const trophies = within(getByTestId("trophies-section"));

    expect(trophies.getByTestId("quiz-trophy-good")).toBeTruthy();
    expect(trophies.getByText("1")).toBeTruthy();
  });

  it("maps local activity counts to the dashboard heatmap", () => {
    const today = new Date();
    const todayKey = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");
    mockUseUserActivity.mockReturnValue({
      dailyCounts: { [todayKey]: 3 },
      startedPathwayIds: [],
      recentQuizEventIds: [],
      status: "success",
      errorMessage: null,
      load: jest.fn(),
      retry: jest.fn(),
      record: jest.fn(),
    });

    const { getByTestId } = renderDashboard();

    expect(getByTestId(`activity-day-${todayKey}`).props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: "#8B5CF6" })]),
    );
  });

  it("uses the documented first and last names when fullName is null", () => {
    mockUseAuth.mockReturnValue({
      ...mockUseAuth(),
      state: {
        status: "authenticated",
        user: {
          id: "user-1",
          email: "maya@example.com",
          role: "user",
          fullName: null,
          firstName: "Maya",
          lastName: "Okafor",
          emailVerified: true,
          createdAt: "2026-01-01",
        },
      },
    });

    const { getByText } = renderDashboard();

    expect(getByText(/Maya/)).toBeTruthy();
  });

  it("renders a fallback greeting when no authenticated user name is available", () => {
    mockUseAuth.mockReturnValue({
      ...mockUseAuth(),
      state: {
        status: "authenticated",
        user: {
          id: "user-1",
          email: "maya@example.com",
          role: "user",
          fullName: null,
          firstName: null,
          lastName: null,
          emailVerified: true,
          createdAt: "2026-01-01",
        },
      },
    });

    const { getByText } = renderDashboard();

    expect(getByText(/there/)).toBeTruthy();
  });

  it("does not render new-user zero states while active-pathway data is loading", () => {
    mockUseActivePathway.mockReturnValue({
      activePathway: null,
      data: null,
      status: "loading",
      fetchStatus: "fetching",
      isPending: true,
      isFetching: true,
      isError: false,
      errorMessage: null,
      errorStatus: null,
      updatedAt: null,
      retry: jest.fn(),
    });
    const { getByTestId, getByText, queryByTestId } = renderDashboard();

    expect(getByTestId("dashboard-hero-card")).toBeTruthy();
    expect(getByText("Loading your pathway…")).toBeTruthy();
    expect(queryByTestId("projects-empty-state")).toBeNull();
    expect(queryByTestId("dashboard-hero-card")).toBeTruthy();
  });

  it("keeps the dashboard artwork visible when pathway loading fails", () => {
    mockUseActivePathway.mockReturnValue({
      activePathway: null,
      data: null,
      status: "error",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: true,
      errorMessage: "Unable to connect.",
      errorStatus: 0,
      updatedAt: null,
      retry: jest.fn(),
    });
    const { getByTestId, getByText } = renderDashboard();

    expect(getByTestId("dashboard-hero-card")).toBeTruthy();
    expect(getByText("Unable to connect.")).toBeTruthy();
  });

  it("navigates from the new-user Continue action to Explore", async () => {
    const { getByLabelText, getByText } = renderDashboard();
    fireEvent.press(getByLabelText("Continue"));
    await waitFor(() => expect(getByText("Explore destination")).toBeTruthy());
  });

  it("opens Explore from the floating tab bar", async () => {
    const { getByLabelText, getByText } = renderDashboard();
    fireEvent.press(getByLabelText("Explore"));
    await waitFor(() => expect(getByText("Explore destination")).toBeTruthy());
  });

  it("opens Notifications from the dashboard notification icon", async () => {
    const { getByTestId, getByText } = renderDashboard();
    fireEvent.press(getByTestId("notifications-button"));
    await waitFor(() => expect(getByText("Notifications destination")).toBeTruthy());
  });

  it("opens the account hub when the profile avatar is pressed", async () => {
    const { getByTestId, getByText } = renderDashboard();
    fireEvent.press(getByTestId("profile-button"));
    await waitFor(() => expect(getByText("Account destination")).toBeTruthy());
  });

  it("keeps the hero visible when switching Home → Explore → Home", async () => {
    const { getByLabelText, getByText, getByTestId } = renderDashboard();
    fireEvent.press(getByLabelText("Explore"));
    await waitFor(() => expect(getByText("Explore destination")).toBeTruthy());
    fireEvent.press(getByText("Back Home"));
    await waitFor(() => expect(getByTestId("dashboard-hero-card")).toBeTruthy());
    expect(getByText("Your pathway\nstarts here!")).toBeTruthy();
  });

  it("renders the saved-pathways count for multiple saved pathways", () => {
    mockUseSavedPathways.mockReturnValue({
      pathways: [
        {
          career: {
            id: "career-1",
            slug: "frontend-developer",
            title: "Frontend Developer",
            retired: false,
          },
          isActive: true,
          progress: { completed: 2, total: 5, percentage: 40 },
        },
        {
          career: {
            id: "career-2",
            slug: "data-analyst",
            title: "Data Analyst",
            retired: false,
          },
          isActive: false,
          progress: { completed: 0, total: 3, percentage: 0 },
        },
      ],
      status: "success",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: false,
      data: [],
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
      retry: jest.fn(),
    });

    const { getByTestId } = renderDashboard();
    expect(within(getByTestId("pathways-stat")).getByText("2")).toBeTruthy();
  });

  it("counts unique server and locally saved pathways together", () => {
    mockUseSavedPathways.mockReturnValue({
      pathways: [
        {
          career: {
            id: "career-1",
            slug: "frontend-developer",
            title: "Frontend Developer",
            retired: false,
          },
          isActive: true,
          progress: { completed: 2, total: 5, percentage: 40 },
        },
      ],
      status: "success",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: false,
      data: [],
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
      retry: jest.fn(),
    });
    mockUseSavedCareers.mockReturnValue({
      careers: [
        {
          id: "career-1",
          slug: "frontend-developer",
          title: "Frontend Developer",
          shortDescription: "",
        },
        {
          id: "career-2",
          slug: "data-analyst",
          title: "Data Analyst",
          shortDescription: "",
        },
      ],
      status: "success",
      errorMessage: null,
      mutationError: null,
      isSaving: false,
      load: jest.fn(),
      toggle: jest.fn(),
    });

    const { getByTestId } = renderDashboard();
    expect(within(getByTestId("pathways-stat")).getByText("2")).toBeTruthy();
  });

  it("shows actual active progress and resumes its roadmap", async () => {
    process.env.EXPO_PUBLIC_DASHBOARD_FIXTURE = "existing";
    mockUseActivePathway.mockReturnValue({
      activePathway: {
        career: {
          id: "career-1",
          slug: "frontend-developer",
          title: "Frontend Developer",
          roleSummary: "Build web interfaces.",
          retired: false,
        },
        pathway: { id: "pathway-1", title: "Frontend Pathway" },
        progress: {
          completed: 2,
          total: 5,
          percentage: 38,
          nextStepId: "step-3",
          selfReported: true,
          startStepId: null,
        },
        steps: [
          {
            id: "step-3",
            order: 3,
            title: "Semantic HTML",
            skills: [],
            status: "IN_PROGRESS",
          },
        ],
      },
      data: {
        career: {
          id: "career-1",
          slug: "frontend-developer",
          title: "Frontend Developer",
          roleSummary: "Build web interfaces.",
          retired: false,
        },
        pathway: { id: "pathway-1", title: "Frontend Pathway" },
        progress: {
          completed: 2,
          total: 5,
          percentage: 38,
          nextStepId: "step-3",
          selfReported: true,
          startStepId: null,
        },
        steps: [
          {
            id: "step-3",
            order: 3,
            title: "Semantic HTML",
            skills: [],
            status: "IN_PROGRESS",
          },
        ],
      },
      status: "success",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: false,
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
      retry: jest.fn(),
    });

    const { getByTestId, getByText } = renderDashboard();
    expect(getByTestId("dashboard-hero-card")).toBeTruthy();
    expect(getByText("Frontend Pathway")).toBeTruthy();
    expect(getByText("Next up")).toBeTruthy();
    expect(getByText("Semantic HTML")).toBeTruthy();
    expect(getByText("Lesson 3 of 5 · 38% complete")).toBeTruthy();
    expect(getByTestId("dashboard-pathway-progress-track").props.style).toEqual(
      expect.objectContaining({ width: "65%" }),
    );
    expect(getByText("Accessible Form UI")).toBeTruthy();
    fireEvent.press(getByText("Continue lesson"));
    await waitFor(() => expect(getByText("Learning step step-3")).toBeTruthy());
  });

  it("opens pathway details instead of navigating to an invalid next step", async () => {
    mockUseActivePathway.mockReturnValue({
      activePathway: {
        career: {
          id: "career-1",
          slug: "frontend-developer",
          title: "Frontend Developer",
          roleSummary: "Build web interfaces.",
          retired: false,
        },
        pathway: { id: "pathway-1", title: "Frontend Pathway" },
        progress: {
          completed: 5,
          total: 5,
          percentage: 100,
          nextStepId: "missing-step",
          selfReported: true,
          startStepId: null,
        },
        steps: [],
      },
      data: {
        career: {
          id: "career-1",
          slug: "frontend-developer",
          title: "Frontend Developer",
          roleSummary: "Build web interfaces.",
          retired: false,
        },
        pathway: { id: "pathway-1", title: "Frontend Pathway" },
        progress: {
          completed: 5,
          total: 5,
          percentage: 100,
          nextStepId: "missing-step",
          selfReported: true,
          startStepId: null,
        },
        steps: [],
      },
      status: "success",
      fetchStatus: "idle",
      isPending: false,
      isFetching: false,
      isError: false,
      errorMessage: null,
      errorStatus: null,
      updatedAt: Date.now(),
      retry: jest.fn(),
    });

    const { getByText } = renderDashboard();
    fireEvent.press(getByText("View your pathway"));
    await waitFor(() => expect(getByText("Roadmap destination")).toBeTruthy());
  });

  it("routes an existing project Continue action to the Pathway tab", async () => {
    process.env.EXPO_PUBLIC_DASHBOARD_FIXTURE = "existing";
    const { getAllByText, getByText } = renderDashboard();
    fireEvent.press(getAllByText("Continue")[1]);
    await waitFor(() => expect(getByText("Pathway destination")).toBeTruthy());
  });
});
