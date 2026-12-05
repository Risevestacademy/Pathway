import { config } from "@app/config/env";
import { CareersApi } from "../careersApi";
import { HttpCareersRepository } from "../careersRepository";

function response(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

describe("CareersApi", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("reads career cards from the catalogue items envelope", async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      response({
        totals: { pathways: 7, topics: 57, resources: 141 },
        items: [
          {
            id: "career-1",
            slug: "frontend-developer",
            title: "Frontend Developer",
            description: "Builds web interfaces.",
            iconKey: "code",
            targetLevels: ["STUDENT"],
            topicCount: 8,
            resourceCount: 12,
          },
        ],
      }),
    );
    global.fetch = fetchMock;

    await expect(
      new HttpCareersRepository(new CareersApi()).listCareers({
        level: "STUDENT",
        interestSlug: "software-engineering",
      }),
    ).resolves.toEqual([
      {
        id: "career-1",
        slug: "frontend-developer",
        title: "Frontend Developer",
        shortDescription: "Builds web interfaces.",
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      `${config.apiBaseUrl}/api/v1/careers?level=STUDENT&interest=software-engineering`,
      expect.objectContaining({ method: "GET" }),
    );
  });
});
