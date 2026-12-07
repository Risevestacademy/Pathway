import { ApiRequestError, apiRequest } from "@shared/api/client";

export const notificationCategories = [
  "ROADMAP_UPDATES",
  "NEW_OPENINGS",
  "FEEDBACK_REPLIES",
  "RESOURCE_LINK_PROBLEMS",
  "LEARNING_REMINDERS",
  "STREAK_NUDGES",
] as const;

export type NotificationCategory = (typeof notificationCategories)[number];
export type NotificationFilter = "all" | "unread";

export interface NotificationItemDto {
  id: string;
  type: string;
  category: NotificationCategory;
  title: string;
  body: string;
  isRead: boolean;
  readAt: string | null;
  targetType: string | null;
  targetId: string | null;
  createdAt: string;
}

export interface NotificationPageDto {
  items: NotificationItemDto[];
  nextCursor: string | null;
}

export interface NotificationPreferenceDto {
  inAppEnabled: boolean;
  emailEnabled: boolean;
}

export type NotificationPreferencesDto = Record<
  NotificationCategory,
  NotificationPreferenceDto
>;

const categorySet: ReadonlySet<string> = new Set(notificationCategories);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new ApiRequestError(0, "Invalid notifications response", "invalid-response");
}

function parseNotification(value: unknown): NotificationItemDto {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.type !== "string" ||
    typeof value.category !== "string" ||
    !categorySet.has(value.category) ||
    typeof value.title !== "string" ||
    typeof value.body !== "string" ||
    typeof value.isRead !== "boolean" ||
    (value.readAt !== null && typeof value.readAt !== "string") ||
    (value.targetType !== null && typeof value.targetType !== "string") ||
    (value.targetId !== null && typeof value.targetId !== "string") ||
    typeof value.createdAt !== "string"
  ) {
    return invalidResponse();
  }

  return {
    id: value.id,
    type: value.type,
    category: value.category as NotificationCategory,
    title: value.title,
    body: value.body,
    isRead: value.isRead,
    readAt: value.readAt,
    targetType: value.targetType,
    targetId: value.targetId,
    createdAt: value.createdAt,
  };
}

function parseNotificationPage(value: unknown): NotificationPageDto {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    (value.nextCursor !== null &&
      value.nextCursor !== undefined &&
      typeof value.nextCursor !== "string")
  ) {
    return invalidResponse();
  }

  return {
    items: value.items.map(parseNotification),
    nextCursor: typeof value.nextCursor === "string" ? value.nextCursor : null,
  };
}

function parsePreference(value: unknown): NotificationPreferenceDto {
  if (
    !isRecord(value) ||
    typeof value.inAppEnabled !== "boolean" ||
    typeof value.emailEnabled !== "boolean"
  ) {
    return invalidResponse();
  }
  return { inAppEnabled: value.inAppEnabled, emailEnabled: value.emailEnabled };
}

function parsePreferences(value: unknown): NotificationPreferencesDto {
  if (!isRecord(value)) return invalidResponse();
  const entries = notificationCategories.map((category) => {
    const preference = parsePreference(value[category]);
    return [category, preference] as const;
  });
  return Object.fromEntries(entries) as NotificationPreferencesDto;
}

export class NotificationsApi {
  async listNotifications(
    filter: NotificationFilter = "all",
    cursor?: string,
    limit = 20,
  ): Promise<NotificationPageDto> {
    const query = new URLSearchParams({ filter, limit: String(limit) });
    if (cursor) query.set("cursor", cursor);
    const response = await apiRequest<unknown>(
      `/api/v1/me/notifications?${query.toString()}`,
      { requiresAuth: true },
    );
    return parseNotificationPage(response);
  }

  async getUnreadCount(): Promise<number> {
    const response = await apiRequest<unknown>("/api/v1/me/notifications/unread-count", {
      requiresAuth: true,
    });
    if (!isRecord(response) || typeof response.count !== "number" || response.count < 0) {
      return invalidResponse();
    }
    return response.count;
  }

  async markAllRead(): Promise<number> {
    const response = await apiRequest<unknown>("/api/v1/me/notifications/read-all", {
      method: "PATCH",
      requiresAuth: true,
    });
    if (!isRecord(response) || typeof response.unreadCount !== "number") {
      return invalidResponse();
    }
    return response.unreadCount;
  }

  async markRead(id: string): Promise<void> {
    await apiRequest(`/api/v1/me/notifications/${encodeURIComponent(id)}/read`, {
      method: "PATCH",
      requiresAuth: true,
    });
  }

  async getPreferences(): Promise<NotificationPreferencesDto> {
    const response = await apiRequest<unknown>("/api/v1/me/notification-preferences", {
      requiresAuth: true,
    });
    return parsePreferences(response);
  }

  async updatePreference(
    category: NotificationCategory,
    update: Partial<NotificationPreferenceDto>,
  ): Promise<NotificationPreferenceDto> {
    const response = await apiRequest<unknown>(
      `/api/v1/me/notification-preferences/${category}`,
      { method: "PATCH", requiresAuth: true, body: update },
    );
    return parsePreference(response);
  }
}

export const notificationsApi = new NotificationsApi();
