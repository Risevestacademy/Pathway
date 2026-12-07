import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Pressable, Text, View } from "react-native";
import { configureApiAuth } from "@shared/api/client";
import type { ActivePathwayResponseDto } from "@features/dashboard/types";
import {
  clearDashboardQueryCache,
  refreshDashboardQueries,
  updateDashboardActivePathwayCache,
  updateDashboardStepCache,
  useActivePathway,
  usePathwayProgress,
  usePathwayResources,
  usePathwayTasks,
  useSavedPathways,
} from "../useDashboardQueries";

type QueryStackParamList = { Home: undefined; Away: undefined };
const Stack = createNativeStackNavigator<QueryStackParamList>();
const fetchMock = jest.fn();
const originalFetch = global.fetch;

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

function ActivePathwayProbe({
  navigation,
}: NativeStackScreenProps<QueryStackParamList, "Home">) {
  const query = useActivePathway("restored-user");
  return (
    <View>
      <Text testID="query-status">{query.status}</Text>
      <Text testID="fetch-status">{query.fetchStatus}</Text>
      <Text testID="query-error">{query.errorStatus ?? "none"}</Text>
      <Text testID="career-title">{query.data?.career?.title ?? "no active pathway"}</Text>
      <Pressable onPress={() => void query.retry()}>
        <Text>Retry pathway</Text>
      </Pressable>
      <Pressable onPress={() => navigation.navigate("Away")}>
        <Text>Open other screen</Text>
      </Pressable>
    </View>
  );
}

function StepProgressProbe() {
  const active = useActivePathway("step-user");
  const saved = useSavedPathways("step-user");
  return (
    <View>
      <Text testID="active-progress">
        {active.data?.progress?.completed}/{active.data?.progress?.total}:
        {active.data?.progress?.percentage}
      </Text>
      <Text testID="saved-progress">
        {saved.pathways[0]?.progress.completed}/{saved.pathways[0]?.progress.total}:
        {saved.pathways[0]?.progress.percentage}
      </Text>
    </View>
  );
}

function LazyPathwayProbe() {
  const [tab, setTab] = React.useState("Overview");
  const progress = usePathwayProgress("lazy-pathway");
  const resources = usePathwayResources("lazy-pathway", tab === "Resources");
  const tasks = usePathwayTasks("lazy-pathway", tab === "Practice tasks");
  return <View><Text testID="lazy-status">{progress.status}:{resources.status}:{tasks.status}</Text><Pressable onPress={() => setTab("Resources")}><Text>Resources</Text></Pressable><Pressable onPress={() => setTab("Practice tasks")}><Text>Practice tasks</Text></Pressable></View>;
}

function renderProbe() {
  return render(
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Home" component={ActivePathwayProbe} />
        <Stack.Screen name="Away">
          {({ navigation }) => (
            <Pressable onPress={() => navigation.goBack()}>
              <Text>Return Home</Text>
            </Pressable>
          )}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

const activePathway: ActivePathwayResponseDto = {
  career: {
    id: "career-1",
    slug: "frontend-developer",
    title: "Frontend Developer",
    roleSummary: "Build web interfaces.",
    retired: false,
  },
  pathway: { id: "pathway-1", title: "Frontend Pathway" },
  progress: {
    completed: 1,
    total: 3,
    percentage: 33,
    nextStepId: "step-2",
    selfReported: true,
    startStepId: null,
  },
  steps: [
    {
      id: "step-2",
      order: 2,
      title: "Semantic HTML",
      skills: [],
      status: "IN_PROGRESS",
    },
  ],
};

describe("useActivePathway", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearDashboardQueryCache();
    global.fetch = fetchMock;
    configureApiAuth({
      getAccessToken: () => "active-query-token",
      refreshAccessToken: jest.fn(async () => null),
    });
  });

  afterEach(() => {
    configureApiAuth(null);
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("keeps a visible pending query while the initial request is loading", async () => {
    const deferred: { resolve: (value: Response) => void } = {
      resolve: () => undefined,
    };
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          deferred.resolve = resolve;
        }),
    );
    const screen = renderProbe();
    await waitFor(() => {
      expect(screen.getByTestId("query-status").props.children).toBe("loading");
      expect(screen.getByTestId("fetch-status").props.children).toBe("fetching");
    });
    expect(screen.getByTestId("career-title").props.children).toBe("no active pathway");
    deferred.resolve(response(activePathway));
    await waitFor(() =>
      expect(screen.getByText("Frontend Developer")).toBeTruthy(),
    );
  });

  it("selects the empty state only from the successful no-active response", async () => {
    fetchMock.mockResolvedValue(response({ steps: [] }));
    const screen = renderProbe();
    await waitFor(() =>
      expect(screen.getByTestId("query-status").props.children).toBe("success"),
    );
    expect(screen.getByTestId("career-title").props.children).toBe("no active pathway");
    expect(screen.getByTestId("query-error").props.children).toBe("none");
  });

  it("keeps the active hero data during a background refetch", async () => {
    fetchMock.mockResolvedValueOnce(response(activePathway));
    const screen = renderProbe();
    await waitFor(() =>
      expect(screen.getByText("Frontend Developer")).toBeTruthy(),
    );

    const deferred: { resolve: (value: Response) => void } = {
      resolve: () => undefined,
    };
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          deferred.resolve = resolve;
        }),
    );
    fireEvent.press(screen.getByText("Retry pathway"));
    await waitFor(() => {
      expect(screen.getByTestId("query-status").props.children).toBe("success");
      expect(screen.getByTestId("fetch-status").props.children).toBe("fetching");
    });

    expect(screen.getByText("Frontend Developer")).toBeTruthy();

    deferred.resolve(response(activePathway));
    await waitFor(() =>
      expect(screen.getByTestId("fetch-status").props.children).toBe("idle"),
    );
  });

  it("refreshes stale data on navigation focus without replacing the cached hero", async () => {
    let now = 1_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    fetchMock.mockResolvedValueOnce(response(activePathway));
    const screen = renderProbe();
    await waitFor(() =>
      expect(screen.getByText("Frontend Developer")).toBeTruthy(),
    );

    const deferred: { resolve: (value: Response) => void } = {
      resolve: () => undefined,
    };
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          deferred.resolve = resolve;
        }),
    );
    now += 31_000;
    fireEvent.press(screen.getByText("Open other screen"));
    await waitFor(() => expect(screen.getByText("Return Home")).toBeTruthy());
    fireEvent.press(screen.getByText("Return Home"));

    await waitFor(() => {
      expect(screen.getByTestId("query-status").props.children).toBe("success");
      expect(screen.getByTestId("fetch-status").props.children).toBe("fetching");
    });
    expect(screen.getByText("Frontend Developer")).toBeTruthy();

    deferred.resolve(response(activePathway));
    await waitFor(() =>
      expect(screen.getByTestId("fetch-status").props.children).toBe("idle"),
    );
  });

  it("keeps authentication failures distinct from empty responses", async () => {
    fetchMock.mockResolvedValue(response({ message: "Unauthorized" }, 401));
    const screen = renderProbe();
    await waitFor(() =>
      expect(screen.getByTestId("query-status").props.children).toBe("error"),
    );
    expect(screen.getByTestId("query-error").props.children).toBe(401);
    expect(screen.getByTestId("career-title").props.children).toBe("no active pathway");
  });

  it("keeps network failures distinct from empty responses", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    const screen = renderProbe();
    await waitFor(() =>
      expect(screen.getByTestId("query-status").props.children).toBe("error"),
    );
    expect(screen.getByTestId("query-error").props.children).toBe(0);
    expect(screen.getByTestId("career-title").props.children).toBe("no active pathway");
  });

  it("reuses the user's cached active pathway when the dashboard is reopened", async () => {
    fetchMock.mockResolvedValue(response(activePathway));
    const firstScreen = renderProbe();
    await waitFor(() =>
      expect(firstScreen.getByText("Frontend Developer")).toBeTruthy(),
    );
    firstScreen.unmount();

    const reopenedScreen = renderProbe();
    expect(reopenedScreen.getByText("Frontend Developer")).toBeTruthy();
    await waitFor(() =>
      expect(reopenedScreen.getByTestId("query-status").props.children).toBe("success"),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not let a pre-mutation GET overwrite the mutation result", async () => {
    const deferred: { resolve: (value: Response) => void } = {
      resolve: () => undefined,
    };
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          deferred.resolve = resolve;
        }),
    );
    const screen = renderProbe();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    const activatedPathway: ActivePathwayResponseDto = {
      ...activePathway,
      career: {
        id: "career-2",
        slug: "activated-pathway",
        title: "Activated pathway",
        roleSummary: "A pathway.",
        retired: false,
      },
    };
    updateDashboardActivePathwayCache("restored-user", activatedPathway);
    deferred.resolve(response(activePathway));

    await waitFor(() =>
      expect(screen.getByTestId("career-title").props.children).toBe("Activated pathway"),
    );
    screen.unmount();
  });

  it("starts a new forced reconciliation request while an older GET is pending", async () => {
    const deferred: { resolve: (value: Response) => void } = {
      resolve: () => undefined,
    };
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          deferred.resolve = resolve;
        }),
    );
    const screen = renderProbe();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const reconciledPathway = {
      ...activePathway,
      career: { ...activePathway.career, title: "Reconciled pathway" },
    };
    fetchMock.mockResolvedValueOnce(response(reconciledPathway)).mockResolvedValueOnce(response([]));

    await act(async () => {
      await refreshDashboardQueries("restored-user");
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    deferred.resolve(response(activePathway));

    await waitFor(() =>
      expect(screen.getByTestId("career-title").props.children).toBe("Reconciled pathway"),
    );
    screen.unmount();
  });

  it("updates active and saved pathway progress after step completion", async () => {
    const savedPathway = {
      career: {
        id: "career-1",
        slug: "frontend-developer",
        title: "Frontend Developer",
        retired: false,
      },
      isActive: true,
      progress: { completed: 1, total: 3, percentage: 33 },
    };
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        response(url.includes("/active-pathway") ? activePathway : [savedPathway]),
      ),
    );
    const screen = render(
      <NavigationContainer>
        <Stack.Navigator>
          <Stack.Screen name="Home" component={StepProgressProbe} />
          <Stack.Screen name="Away" component={StepProgressProbe} />
        </Stack.Navigator>
      </NavigationContainer>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("saved-progress").props.children).toEqual([1, "/", 3, ":", 33]),
    );

    act(() => updateDashboardStepCache("step-user", "step-2", "COMPLETED"));

    expect(screen.getByTestId("active-progress").props.children).toEqual([2, "/", 3, ":", 67]);
    expect(screen.getByTestId("saved-progress").props.children).toEqual([2, "/", 3, ":", 67]);
  });
});

describe("pathway endpoint loading", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearDashboardQueryCache();
    global.fetch = fetchMock;
    configureApiAuth({ getAccessToken: () => "pathway-token", refreshAccessToken: jest.fn(async () => null) });
    fetchMock.mockImplementation((url: string) => {
      const body = url.includes("/progress")
        ? { pathwayId: "lazy-pathway", progress: { completed: 0, total: 1, percentage: 0, selfReported: true }, stages: [], completedSteps: [], nextStep: null }
        : url.endsWith("/resources")
          ? { pathwayId: "lazy-pathway", stages: [], optionalPaidCourses: [] }
          : { pathwayId: "lazy-pathway", stages: [] };
      return Promise.resolve(response(body));
    });
  });
  afterEach(() => { configureApiAuth(null); global.fetch = originalFetch; });

  it("fetches progress on entry, then only the endpoint for the selected tab", async () => {
    const view = render(<NavigationContainer><Stack.Navigator><Stack.Screen name="Home" component={LazyPathwayProbe} /><Stack.Screen name="Away">{() => <View />}</Stack.Screen></Stack.Navigator></NavigationContainer>);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][0]).toContain("/api/v1/pathways/lazy-pathway/progress");
    fireEvent.press(view.getByText("Resources"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[1][0]).toContain("/api/v1/pathways/lazy-pathway/resources");
    fireEvent.press(view.getByText("Practice tasks"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(fetchMock.mock.calls[2][0]).toContain("/api/v1/pathways/lazy-pathway/tasks");
  });
});
