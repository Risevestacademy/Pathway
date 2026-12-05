import { configureApiAuth } from "@shared/api/client";
import { skillsAssessmentApi } from "../skillsAssessmentApi";

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("SkillsAssessmentApi", () => {
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock;
    configureApiAuth({
      getAccessToken: () => "pathway-access-token",
      refreshAccessToken: jest.fn(),
    });
  });

  afterEach(() => {
    configureApiAuth(null);
    global.fetch = originalFetch;
  });

  it("loads the signed-in user's assessment", async () => {
    fetchMock.mockResolvedValue(
      response({
        careerId: "career-1",
        pathwayId: "pathway-1",
        lastAssessedAt: null,
        stages: [
          {
            stageId: "stage-1",
            stageTitle: "Foundations",
            stageOrder: 1,
            skills: [
              {
                skillId: "skill-1",
                skillName: "SQL",
                status: "DONT_HAVE",
                rating: null,
                assessedAt: null,
              },
            ],
          },
        ],
      }),
    );

    await expect(skillsAssessmentApi.getAssessment()).resolves.toMatchObject({
      pathwayId: "pathway-1",
      stages: [{ skills: [{ skillId: "skill-1", status: "DONT_HAVE" }] }],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/me/skills/assessment"),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer pathway-access-token" }),
      }),
    );
  });

  it("saves an assessment using skill IDs and only rates skills marked HAVE", async () => {
    fetchMock.mockResolvedValue(
      response({
        updated: 2,
        allGapsClosed: false,
        startStepId: "step-1",
        startStepTitle: "SQL basics",
        startStepDescription: "Learn to query data.",
        stats: { have: 1, dontHave: 1, notSure: 0 },
        gaps: [
          {
            skillId: "skill-2",
            skillName: "Data visualization",
            stepId: "step-1",
            stepTitle: "SQL basics",
            stepOrder: 1,
          },
        ],
      }),
    );

    await skillsAssessmentApi.saveAssessment([
      { skillId: "skill-1", status: "HAVE", rating: 0 },
      { skillId: "skill-2", status: "DONT_HAVE" },
    ]);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/me/skills/assessment"),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          skills: [
            { skillId: "skill-1", status: "HAVE", rating: 0 },
            { skillId: "skill-2", status: "DONT_HAVE" },
          ],
        }),
      }),
    );
  });

  it("resets assessments and replaces profile skills through their separate endpoints", async () => {
    fetchMock.mockResolvedValueOnce(response(undefined, 204));
    await skillsAssessmentApi.resetAssessment();
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/v1/me/skills/assessment"),
      expect.objectContaining({ method: "DELETE" }),
    );

    fetchMock.mockResolvedValueOnce(response(undefined, 204));
    await skillsAssessmentApi.replaceMySkills(["skill-1", "skill-2"]);
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/v1/me/skills"),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ skillIds: ["skill-1", "skill-2"] }),
      }),
    );
  });
});
