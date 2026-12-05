import { configureApiAuth } from "@shared/api/client";
import { NotificationsApi } from "../notificationsApi";

function response(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("NotificationsApi", () => {
  const originalFetch = global.fetch;
  const api = new NotificationsApi();
  const fetchMock = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock;
    configureApiAuth({
      getAccessToken: () => "notification-access-token",
      refreshAccessToken: jest.fn(),
    });
  });

  afterEach(() => {
    configureApiAuth(null);
    global.fetch = originalFetch;
  });

  it("requests a filtered, cursor-paginated notification page with authentication", async () => {
    fetchMock.mockResolvedValue(
      response(200, {
        items: [
          {
            id: "notification-1",
            type: "FEEDBACK_REPLIED",
            category: "FEEDBACK_REPLIES",
            title: "We replied to your feedback",
            body: "A reply is ready.",
            isRead: false,
            readAt: null,
            targetType: "FEEDBACK",
            targetId: "feedback-1",
            createdAt: "2026-11-24T09:15:30.123Z",
          },
        ],
        nextCursor: null,
      }),
    );

    await expect(api.listNotifications("unread", "cursor/value")).resolves.toMatchObject({
      items: [{ id: "notification-1", category: "FEEDBACK_REPLIES", isRead: false }],
      nextCursor: null,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        "/api/v1/me/notifications?filter=unread&limit=20&cursor=cursor%2Fvalue",
      ),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer notification-access-token" }),
      }),
    );
  });

  it("marks an individual notification read with PATCH and accepts 204", async () => {
    fetchMock.mockResolvedValue(response(204));

    await expect(api.markRead("notification-id")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/me/notifications/notification-id/read"),
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("loads the unread count and marks all notifications read", async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, { count: 3 }))
      .mockResolvedValueOnce(response(200, { unreadCount: 0 }));

    await expect(api.getUnreadCount()).resolves.toBe(3);
    await expect(api.markAllRead()).resolves.toBe(0);

    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/v1/me/notifications/read-all"),
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("loads and updates notification preferences", async () => {
    const preferenceMap = {
      ROADMAP_UPDATES: { inAppEnabled: true, emailEnabled: false },
      NEW_OPENINGS: { inAppEnabled: true, emailEnabled: false },
      FEEDBACK_REPLIES: { inAppEnabled: true, emailEnabled: false },
      RESOURCE_LINK_PROBLEMS: { inAppEnabled: true, emailEnabled: false },
      LEARNING_REMINDERS: { inAppEnabled: true, emailEnabled: false },
      STREAK_NUDGES: { inAppEnabled: true, emailEnabled: false },
    };
    fetchMock
      .mockResolvedValueOnce(response(200, preferenceMap))
      .mockResolvedValueOnce(response(200, { inAppEnabled: true, emailEnabled: true }));

    await expect(api.getPreferences()).resolves.toMatchObject({
      ROADMAP_UPDATES: { inAppEnabled: true, emailEnabled: false },
    });
    await expect(
      api.updatePreference("ROADMAP_UPDATES", { emailEnabled: true }),
    ).resolves.toEqual({ inAppEnabled: true, emailEnabled: true });

    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining(
        "/api/v1/me/notification-preferences/ROADMAP_UPDATES",
      ),
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ emailEnabled: true }),
      }),
    );
  });
});
