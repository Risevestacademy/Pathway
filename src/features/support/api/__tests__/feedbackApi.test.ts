import { configureApiAuth } from "@shared/api/client";
import { feedbackApi } from "../feedbackApi";

function response(body: unknown, status = 201): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("FeedbackApi", () => {
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock;
    configureApiAuth({
      getAccessToken: () => "feedback-access-token",
      refreshAccessToken: jest.fn(),
    });
  });

  afterEach(() => {
    configureApiAuth(null);
    global.fetch = originalFetch;
  });

  it("submits general feedback with authentication and the documented target", async () => {
    fetchMock.mockResolvedValue(response({ message: "Feedback received" }));

    await expect(
      feedbackApi.submit({
        category: "BROKEN_LINK",
        description: "A learning resource link is broken.",
      }),
    ).resolves.toEqual({ message: "Feedback received" });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/feedback"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer feedback-access-token",
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          category: "BROKEN_LINK",
          description: "A learning resource link is broken.",
          section: "GENERAL",
          targetType: "OTHER",
        }),
      }),
    );
  });

  it("rejects an invalid success response", async () => {
    fetchMock.mockResolvedValue(response({}));
    await expect(
      feedbackApi.submit({ category: "OTHER", description: "An idea." }),
    ).rejects.toMatchObject({ kind: "invalid-response" });
  });
});
