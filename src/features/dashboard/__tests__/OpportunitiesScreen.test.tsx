import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { OpportunitiesScreen, OpportunityDetailScreen } from "../screens/OpportunitiesScreen";
import { useActivePathway } from "../hooks/useDashboardQueries";
import { opportunitiesApi } from "../api/opportunitiesApi";
import { skillsAssessmentApi } from "../api/skillsAssessmentApi";

jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: () => ({ state: { status: "authenticated", user: { id: "opportunity-user" } } }),
}));
jest.mock("../hooks/useDashboardQueries", () => ({
  useActivePathway: jest.fn(),
}));
jest.mock("../api/opportunitiesApi", () => ({
  opportunitiesApi: {
    list: jest.fn(),
    getById: jest.fn(),
    save: jest.fn(),
    unsave: jest.fn(),
  },
}));
jest.mock("../api/skillsAssessmentApi", () => ({
  skillsAssessmentApi: { getAssessment: jest.fn() },
}));
jest.mock("../components/DashboardScreenFrame", () => ({
  DashboardScreenFrame: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const activePathway = {
  activePathway: {
    career: { id: "career-1" },
    pathway: { id: "pathway-1" },
    progress: null,
    steps: [],
  },
  data: null,
  status: "success",
  fetchStatus: "idle",
  isPending: false,
  isFetching: false,
  isError: false,
  errorMessage: null,
  errorStatus: null,
  updatedAt: Date.now(),
  retry: jest.fn(),
};

describe("OpportunitiesScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useActivePathway).mockReturnValue(activePathway as never);
    jest.mocked(skillsAssessmentApi.getAssessment).mockResolvedValue({
      careerId: "career-1",
      pathwayId: "pathway-1",
      lastAssessedAt: null,
      stages: [],
    });
    jest.mocked(opportunitiesApi.list).mockResolvedValue([
      {
        id: "opportunity-1",
        title: "UX Design Intern",
        type: "INTERNSHIP",
        organisation: "Kuda",
        location: "Lagos - Hybrid",
        status: "CLOSING_SOON",
        deadline: "2026-12-07T23:59:00.000Z",
        summary: "Help the design team improve product experiences.",
        isSaved: false,
      },
    ]);
  });

  it("defaults to active-career listings and opens opportunity details", async () => {
    const navigation = { navigate: jest.fn() };
    const screen = render(
      <OpportunitiesScreen
        navigation={navigation as never}
        route={{ key: "Opportunities", name: "Opportunities", params: undefined } as never}
      />,
    );

    await waitFor(() => expect(screen.getByText("UX Design Intern")).toBeTruthy());
    const filterChips = screen.getByTestId("opportunity-filter-chips");
    expect(filterChips.props.style).toEqual(
      expect.objectContaining({ flexGrow: 0, flexShrink: 0 }),
    );
    expect(filterChips.props.contentContainerStyle).toEqual(
      expect.objectContaining({ alignItems: "center" }),
    );
    await waitFor(() => {
      const lastCall = jest.mocked(opportunitiesApi.list).mock.calls.at(-1);
      expect(lastCall?.[0]).toMatchObject({ careerId: "career-1" });
    });
    fireEvent.press(screen.getByText("All"));
    await waitFor(() => {
      const lastCall = jest.mocked(opportunitiesApi.list).mock.calls.at(-1);
      expect(lastCall?.[0]?.careerId).toBeUndefined();
    });
    fireEvent.press(screen.getByText("UX Design Intern"));
    expect(navigation.navigate).toHaveBeenCalledWith("OpportunityDetail", {
      opportunityId: "opportunity-1",
      isSaved: false,
    });
  });

  it("saves a listing from the results card", async () => {
    jest.mocked(opportunitiesApi.save).mockResolvedValue(undefined);
    const screen = render(
      <OpportunitiesScreen
        navigation={{ navigate: jest.fn() } as never}
        route={{ key: "Opportunities", name: "Opportunities", params: undefined } as never}
      />,
    );

    await waitFor(() => expect(screen.getByText("UX Design Intern")).toBeTruthy());
    fireEvent.press(screen.getByTestId("save-opportunity-opportunity-1"));

    await waitFor(() =>
      expect(opportunitiesApi.save).toHaveBeenCalledWith("opportunity-1"),
    );
    expect(screen.getByLabelText("Unsave UX Design Intern")).toBeTruthy();
  });

  it("shows a closed listing and requests similar opportunities by career", async () => {
    jest.mocked(opportunitiesApi.getById).mockResolvedValue({
      id: "opportunity-closed",
      title: "UX Design Intern",
      type: "INTERNSHIP",
      organisation: "Kuda",
      location: "Lagos - Hybrid",
      status: "CLOSED",
      deadline: "2026-10-30T23:59:00.000Z",
      description: "Work with the product design team.",
      responsibilities: [],
      audience: [],
      pay: null,
      duration: "6 months",
      startDate: null,
      applyUrl: "https://example.com/apply",
      careers: [{ id: "career-1", title: "Product Designer" }],
      skills: [{ id: "skill-1", name: "Figma" }],
    });
    const navigation = { goBack: jest.fn(), navigate: jest.fn() };
    const screen = render(
      <OpportunityDetailScreen
        navigation={navigation as never}
        route={
          {
            key: "OpportunityDetail",
            name: "OpportunityDetail",
            params: { opportunityId: "opportunity-closed" },
          } as never
        }
      />,
    );

    await waitFor(() =>
      expect(screen.getByText(/Applications closed on/)).toBeTruthy(),
    );
    expect(screen.getByText("Not assessed")).toBeTruthy();
    fireEvent.press(screen.getByText("See similar roles"));

    expect(navigation.navigate).toHaveBeenCalledWith("Opportunities", {
      careerId: "career-1",
      excludeId: "opportunity-closed",
    });
  });
});
