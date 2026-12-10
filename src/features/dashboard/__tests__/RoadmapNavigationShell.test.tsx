import React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { useAuth } from "@features/auth/context/AuthContext";
import { useActivePathway, usePathwayDetails, usePathwayProgress, useSavedPathways } from "../hooks/useDashboardQueries";
import { PathwayTabScreen } from "../screens/DashboardSecondaryScreens";
import { PathwayDetailShellScreen } from "../screens/PathwayDetailShellScreen";

jest.mock("@features/auth/context/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../hooks/useDashboardQueries", () => ({
  useActivePathway: jest.fn(),
  useSavedPathways: jest.fn(),
  usePathwayDetails: jest.fn(),
  usePathwayProgress: jest.fn(),
}));
jest.mock("../components/DashboardScreenFrame", () => ({
  DashboardScreenFrame: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("../screens/PathwayResourcesTab", () => ({
  PathwayResourcesTab: ({
    onShowQuiz,
  }: {
    onShowQuiz?: (stageId: string, stageTitle: string) => void;
  }) => {
    const {
      Pressable: MockPressable,
      Text: MockText,
    } = jest.requireActual<typeof import("react-native")>("react-native");
    return (
      <>
        <MockText>Resources tab content</MockText>
        <MockPressable
          accessibilityRole="button"
          onPress={() => onShowQuiz?.("stage-1", "Foundations")}
        >
          <MockText>Open stage quiz</MockText>
        </MockPressable>
      </>
    );
  },
}));
jest.mock("../screens/PracticeTasksTab", () => ({
  PracticeTasksTab: () => {
    const { Text: MockText } = jest.requireActual<typeof import("react-native")>("react-native");
    return <MockText>Practicals tab content</MockText>;
  },
}));
jest.mock("../screens/PathwayProgressTab", () => ({
  PathwayProgressTab: () => {
    const { Text: MockText } = jest.requireActual<typeof import("react-native")>("react-native");
    return <MockText>Progress tab content</MockText>;
  },
}));
jest.mock("@features/careers/screens/SkillCheckScreen", () => ({
  SkillCheckScreen: () => {
    const ReactMock = jest.requireActual<typeof import("react")>("react");
    const { Pressable: MockPressable, Text: MockText } =
      jest.requireActual<typeof import("react-native")>("react-native");
    const [started, setStarted] = ReactMock.useState(false);
    return (
      <>
        <MockText>Original Skill Check content</MockText>
        <MockPressable onPress={() => setStarted(true)}>
          <MockText>Enter Skill Check</MockText>
        </MockPressable>
        {started ? <MockText>Skill Check state retained</MockText> : null}
      </>
    );
  },
}));

const Stack = createNativeStackNavigator<RootStackParamList>();
const mockUseAuth = jest.mocked(useAuth);
const mockUseSaved = jest.mocked(useSavedPathways);
const mockUseActive = jest.mocked(useActivePathway);
const mockUseDetails = jest.mocked(usePathwayDetails);
const mockUseProgress = jest.mocked(usePathwayProgress);
const pathway = {
  career: { id: "career-1", slug: "designer", title: "Designer", retired: false },
  isActive: true,
  progress: { completed: 1, total: 8, percentage: 13 },
};

function renderPathwayTab(initialParams?: RootStackParamList["PathwayTab"]) {
  return render(
    <NavigationContainer>
      <Stack.Navigator initialRouteName="PathwayTab" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="PathwayTab" component={PathwayTabScreen} initialParams={initialParams} />
        <Stack.Screen name="PathwayDetail">{({ route }) => <Text>Detail {route.params.pathwayId}</Text>}</Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe("Roadmap navigation shell", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.mockReturnValue({ state: { status: "authenticated", user: { id: "user-1" } } } as never);
    mockUseActive.mockReturnValue({ status: "success", activePathway: { career: { id: "career-1" }, pathway: { id: "path-1" }, progress: { nextStepId: "step-1" }, steps: [{ id: "step-1", title: "Design basics", status: "NOT_STARTED" }] } } as never);
    mockUseSaved.mockReturnValue({ status: "success", pathways: [pathway], data: [pathway], retry: jest.fn() } as never);
    mockUseProgress.mockReturnValue({ status: "success", data: { progress: { pathwayId: "path-1", progress: { completed: 4, total: 8, percentage: 50, selfReported: true }, stages: [], completedSteps: [], nextStep: null }, resources: { pathwayId: "path-1", stages: [], optionalPaidCourses: [] }, tasks: { pathwayId: "path-1", stages: [] } }, retry: jest.fn() } as never);
  });

  it("keeps both grouped tabs available and retains Skill Check state when switching", () => {
    renderPathwayTab();
    expect(screen.getByRole("tab", { name: "Roadmap" }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole("tab", { name: "Skill Check" }).props.accessibilityState).toEqual({ selected: false });
    fireEvent.press(screen.getByRole("tab", { name: "Skill Check" }));
    expect(screen.getByText("Original Skill Check content")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Roadmap" }).props.accessibilityState).toEqual({ selected: false });
    expect(screen.getByRole("tab", { name: "Skill Check" }).props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(screen.getByText("Enter Skill Check"));

    fireEvent.press(screen.getByRole("tab", { name: "Roadmap" }));
    expect(screen.getByText("Your roadmaps")).toBeTruthy();
    fireEvent.press(screen.getByRole("tab", { name: "Skill Check" }));

    expect(screen.getByText("Skill Check state retained")).toBeTruthy();
  });

  it("can be opened directly on Skill Check using the optional route param", () => {
    renderPathwayTab({ tab: "skillCheck" });
    expect(screen.getByText("Original Skill Check content")).toBeTruthy();
    expect(screen.queryByText("Your roadmaps")).toBeNull();
  });

  it("shows loading, error, empty, and successful roadmap states", () => {
    mockUseSaved.mockReturnValue({ status: "loading", pathways: [], data: undefined, retry: jest.fn() } as never);
    renderPathwayTab();
    expect(screen.getByTestId("roadmap-loading")).toBeTruthy();

    mockUseSaved.mockReturnValue({ status: "error", pathways: [], data: undefined, errorMessage: "offline", retry: jest.fn() } as never);
    renderPathwayTab();
    expect(screen.getByText("We couldn't load your roadmaps")).toBeTruthy();

    mockUseSaved.mockReturnValue({ status: "success", pathways: [], data: [], retry: jest.fn() } as never);
    renderPathwayTab();
    expect(screen.getByText("No pathways yet")).toBeTruthy();

    mockUseSaved.mockReturnValue({ status: "success", pathways: [pathway], data: [pathway], retry: jest.fn() } as never);
    renderPathwayTab();
    expect(screen.getByText("Designer")).toBeTruthy();
    expect(screen.getByText("ACTIVE")).toBeTruthy();
    expect(screen.getByText("Currently at · Design basics")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue Designer roadmap" })).toBeTruthy();
    expect(screen.queryByText(/XP/)).toBeNull();
  });

  it("offers only the D10 make-active action for inactive saved pathways", () => {
    const inactivePathway = { ...pathway, isActive: false };
    mockUseSaved.mockReturnValue({ status: "success", pathways: [inactivePathway], data: [inactivePathway], retry: jest.fn() } as never);
    renderPathwayTab();
    fireEvent.press(screen.getByRole("button", { name: "Actions for Designer" }));
    expect(screen.getByRole("button", { name: "Make active" })).toBeTruthy();
    expect(screen.queryByText("Remove pathway")).toBeNull();
  });

  it("keeps all pathway detail tab labels visible and selectable", () => {
    mockUseDetails.mockReturnValue({
      status: "success",
      data: { id: "path-1", career: { id: "career-1", title: "Designer", description: null, retired: false, stageCount: 0, stepCount: 8, resourceCount: 0 }, progress: { completed: 4, total: 8, percentage: 50, selfReported: true, nextStepId: null }, stages: [] },
      retry: jest.fn(),
    } as never);
    render(
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="PathwayDetail" component={PathwayDetailShellScreen} initialParams={{ pathwayId: "path-1" }} />
        </Stack.Navigator>
      </NavigationContainer>,
    );
    expect(screen.getByText("50%")).toBeTruthy();
    expect(screen.getByText("4 of 8 steps")).toBeTruthy();
    const tabNames = ["Overview", "Resources", "Practicals", "Progress"];
    for (const activeTab of tabNames) {
      const tab = screen.getByRole("tab", { name: activeTab });
      fireEvent.press(tab);
      expect(tab.props.accessibilityState).toEqual({ selected: true });
      tabNames.forEach((name) => expect(screen.getByRole("tab", { name })).toBeTruthy());
      if (activeTab === "Resources") expect(screen.getByText("Resources tab content")).toBeTruthy();
      if (activeTab === "Practicals") expect(screen.getByText("Practicals tab content")).toBeTruthy();
    }
  });

  it("opens the registered quiz route from the pathway Resources tab", async () => {
    mockUseProgress.mockReturnValue({
      status: "success",
      data: {
        pathwayId: "path-1",
        progress: { completed: 0, total: 1, percentage: 0, selfReported: true },
        stages: [
          {
            id: "stage-1",
            title: "Foundations",
            order: 1,
            progress: { completed: 0, total: 1, percentage: 0 },
            quiz: { status: "NOT_TAKEN" },
          },
        ],
        completedSteps: [],
        nextStep: {
          id: "step-1",
          title: "Design basics",
          order: 1,
          stage: { id: "stage-1", title: "Foundations", order: 1 },
        },
      },
      retry: jest.fn(),
    } as never);
    mockUseDetails.mockReturnValue({
      status: "success",
      data: {
        id: "path-1",
        career: {
          id: "career-1",
          title: "Designer",
          description: null,
          retired: false,
          stageCount: 1,
          stepCount: 1,
          resourceCount: 0,
        },
        progress: { completed: 0, total: 1, percentage: 0, nextStepId: null, selfReported: true },
        stages: [
          {
            id: "stage-1",
            title: "Foundations",
            order: 1,
            description: null,
            progress: null,
            quiz: { status: "NOT_TAKEN" },
            steps: [],
          },
        ],
      },
      retry: jest.fn(),
    } as never);
    render(
      <NavigationContainer>
        <Stack.Navigator initialRouteName="PathwayDetail" screenOptions={{ headerShown: false }}>
          <Stack.Screen
            name="PathwayDetail"
            component={PathwayDetailShellScreen}
            initialParams={{ pathwayId: "path-1" }}
          />
          <Stack.Screen name="StageQuiz">
            {({ route }) => <Text>Quiz stage {route.params.stageId}</Text>}
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>,
    );

    fireEvent.press(screen.getByRole("tab", { name: "Resources" }));
    fireEvent.press(screen.getByRole("button", { name: "Open stage quiz" }));
    expect(await screen.findByText("Quiz stage stage-1")).toBeTruthy();
  });
});
