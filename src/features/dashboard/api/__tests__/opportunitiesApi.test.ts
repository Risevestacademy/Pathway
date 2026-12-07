import { configureApiAuth } from "@shared/api/client";
import { opportunitiesApi } from "../opportunitiesApi";

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("OpportunitiesApi", () => {
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock;
    configureApiAuth({
      getAccessToken: () => "opportunity-access-token",
      refreshAccessToken: jest.fn(),
    });
  });

  afterEach(() => {
    configureApiAuth(null);
    global.fetch = originalFetch;
  });

  it("queries visible opportunities with optional auth and filters", async () => {
    fetchMock.mockResolvedValue(
      response([
        {
          id: "opportunity-1",
          title: "UX Design Intern",
          type: "INTERNSHIP",
          organisation: "Kuda",
          location: "Lagos - Hybrid",
          status: "CLOSING_SOON",
          deadline: "2026-12-07T23:59:00.000Z",
          summary: "Help the design team improve product experiences.",
          isSaved: true,
        },
      ]),
    );

    await expect(
      opportunitiesApi.list({
        type: "INTERNSHIP",
        careerId: "career-1",
        excludeId: "opportunity-0",
        search: "ux design",
        page: 2,
        limit: 20,
      }),
    ).resolves.toMatchObject([{ id: "opportunity-1", isSaved: true }]);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        "/api/v1/opportunities?type=INTERNSHIP&careerId=career-1&excludeId=opportunity-0&search=ux+design&page=2&limit=20",
      ),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer opportunity-access-token",
        }),
      }),
    );
  });

  it("requires authentication only when requesting saved opportunities", async () => {
    fetchMock.mockResolvedValue(response([]));

    await opportunitiesApi.list({ saved: true });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("saved=true"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer opportunity-access-token",
        }),
      }),
    );
  });

  it("parses details when the detail response omits the list-only summary", async () => {
    fetchMock.mockResolvedValue(
      response({
        id: "opportunity-1",
        title: "UX Design Intern",
        type: "INTERNSHIP",
        organisation: "Kuda",
        location: "Lagos - Hybrid",
        status: "CLOSED",
        responsibilities: ["Improve product experiences"],
        audience: ["Students"],
        pay: "Paid, amount on their site",
        duration: "6 months",
        startDate: null,
        applyUrl: "https://example.com/apply",
        deadline: "2026-10-30T23:59:00.000Z",
        careers: [{ id: "career-1", title: "Product Designer" }],
        skills: [{ id: "skill-1", name: "Figma" }],
        description: "Work with the design team.",
      }),
    );

    await expect(opportunitiesApi.getById("opportunity-1")).resolves.toMatchObject({
      status: "CLOSED",
      careers: [{ id: "career-1" }],
      skills: [{ name: "Figma" }],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/opportunities/opportunity-1"),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: expect.any(String) }) }),
    );
  });

  it("saves and removes a listing using the documented methods", async () => {
    fetchMock.mockResolvedValueOnce(response({ opportunityId: "opportunity-1", savedAt: "now" }));
    await opportunitiesApi.save("opportunity-1");
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/v1/opportunities/opportunity-1/save"),
      expect.objectContaining({ method: "PUT" }),
    );

    fetchMock.mockResolvedValueOnce(response(undefined, 204));
    await opportunitiesApi.unsave("opportunity-1");
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/v1/opportunities/opportunity-1/save"),
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
