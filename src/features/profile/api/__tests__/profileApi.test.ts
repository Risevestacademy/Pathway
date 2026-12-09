import type { ImagePickerAsset } from "expo-image-picker";
import { configureApiAuth } from "@shared/api/client";
import { profileApi } from "../profileApi";

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("ProfileApi", () => {
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock;
    configureApiAuth({
      getAccessToken: () => "profile-access-token",
      refreshAccessToken: jest.fn(),
    });
  });

  afterEach(() => {
    configureApiAuth(null);
    global.fetch = originalFetch;
  });

  it("loads onboarding choices and fields from the documented response", async () => {
    fetchMock.mockResolvedValue(
      response({
        educationLevels: [{ value: "BACHELOR", label: "Bachelor's degree" }],
        internshipOptions: [{ value: "ONE", label: "1 internship" }],
        experienceOptions: [{ value: "UNDER_ONE", label: "Less than 1 year" }],
        skills: [{ id: "skill-1", name: "TypeScript", description: "Typed JavaScript" }],
        fields: [{ id: "field-1", name: "Software Engineering", slug: "software-engineering" }],
      }),
    );

    await expect(profileApi.getOnboardingOptions()).resolves.toMatchObject({
      educationLevels: [{ value: "BACHELOR" }],
      skills: [{ id: "skill-1", name: "TypeScript" }],
      fields: [{ slug: "software-engineering" }],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/onboarding/options"),
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("sends profile edits through the authenticated PATCH route", async () => {
    fetchMock.mockResolvedValue(
      response({
        id: "user-1",
        email: "ada@example.com",
        role: "USER",
        fullName: "Ada Obi",
        emailVerified: true,
        createdAt: "2026-01-01",
        analyticsEnabled: false,
      }),
    );

    await profileApi.updateProfile({ analyticsEnabled: false });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/users/me"),
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({
          Authorization: "Bearer profile-access-token",
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({ analyticsEnabled: false }),
      }),
    );
  });

  it("loads the current dashboard pathway and validates its shape", async () => {
    fetchMock.mockResolvedValue(
      response({
        activePathway: {
          pathwayId: "pathway-1",
          career: {
            id: "career-1",
            title: "Product Designer",
            description: "Design digital products.",
            retired: false,
          },
          progress: {
            completed: 5,
            total: 16,
            percentage: 31,
            nextStepId: "step-6",
            selfReported: false,
          },
        },
      }),
    );

    await expect(profileApi.getDashboard()).resolves.toMatchObject({
      activePathway: {
        pathwayId: "pathway-1",
        career: { title: "Product Designer" },
        progress: { completed: 5, total: 16, percentage: 31 },
      },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/me/dashboard"),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer profile-access-token" }),
      }),
    );

    fetchMock.mockResolvedValue(response({ activePathway: { pathwayId: "incomplete" } }));
    await expect(profileApi.getDashboard()).rejects.toMatchObject({
      kind: "invalid-response",
    });
  });

  it("uses a signed Cloudinary upload and returns its secure URL", async () => {
    const appendSpy = jest.spyOn(FormData.prototype, "append");
    fetchMock
      .mockResolvedValueOnce(
        response({
          cloudName: "pathway-cloud",
          apiKey: "cloud-api-key",
          timestamp: 1700000000,
          signature: "signed-value",
          folder: "avatars/user-1",
        }),
      )
      .mockResolvedValueOnce(response({ secure_url: "https://images.example/avatar.jpg" }));

    const asset: ImagePickerAsset = {
      uri: "file:///avatar.jpg",
      width: 100,
      height: 100,
      fileName: "avatar.jpg",
      mimeType: "image/jpeg",
    };
    await expect(profileApi.uploadAvatar(asset)).resolves.toBe(
      "https://images.example/avatar.jpg",
    );

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/api/v1/media/avatar/signature"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer profile-access-token" }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://api.cloudinary.com/v1_1/pathway-cloud/image/upload",
      expect.objectContaining({ method: "POST" }),
    );
    expect(appendSpy.mock.calls.map(([key]) => key)).toEqual([
      "file",
      "api_key",
      "timestamp",
      "signature",
      "folder",
    ]);
    expect(appendSpy).toHaveBeenNthCalledWith(
      1,
      "file",
      expect.objectContaining({
        uri: "file:///avatar.jpg",
        name: "avatar.jpg",
        type: "image/jpeg",
      }),
    );
    appendSpy.mockRestore();
  });
});
