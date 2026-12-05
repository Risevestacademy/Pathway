import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { ErrorState } from "@shared/components/ErrorState";
import {
  notificationCategories,
  notificationsApi,
  type NotificationCategory,
  type NotificationFilter,
  type NotificationItemDto,
  type NotificationPreferencesDto,
} from "../api/notificationsApi";

type NotificationsProps = NativeStackScreenProps<RootStackParamList, "Notifications">;
type NotificationSettingsProps = NativeStackScreenProps<
  RootStackParamList,
  "NotificationSettings"
>;

const categoryLabels: Record<NotificationCategory, string> = {
  ROADMAP_UPDATES: "Roadmap updates",
  NEW_OPENINGS: "New openings",
  FEEDBACK_REPLIES: "Feedback replies",
  RESOURCE_LINK_PROBLEMS: "Resource link problems",
  LEARNING_REMINDERS: "Learning reminders",
  STREAK_NUDGES: "Streak nudges",
};

const categoryIcons: Record<
  NotificationCategory,
  { name: keyof typeof Ionicons.glyphMap; color: string; background: string }
> = {
  ROADMAP_UPDATES: { name: "book-outline", color: "#3785F7", background: "#E8F1FF" },
  NEW_OPENINGS: { name: "briefcase-outline", color: "#20A86B", background: "#E6F8EF" },
  FEEDBACK_REPLIES: {
    name: "chatbubble-ellipses-outline",
    color: "#8B5CF6",
    background: "#F1EAFE",
  },
  RESOURCE_LINK_PROBLEMS: {
    name: "alert-circle-outline",
    color: "#E8A100",
    background: "#FFF4D6",
  },
  LEARNING_REMINDERS: { name: "time-outline", color: "#5B86E5", background: "#E8F1FF" },
  STREAK_NUDGES: { name: "flame-outline", color: "#F28A27", background: "#FFF0E1" },
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Please try again.";
}

function formatCreatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (elapsedMinutes < 1) return "Just now";
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes} minute${elapsedMinutes === 1 ? "" : "s"} ago`;
  }
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `${elapsedHours} hour${elapsedHours === 1 ? "" : "s"} ago`;
  if (elapsedHours < 48) return "Yesterday";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function ScreenHeader({
  title,
  onBack,
  action,
}: {
  title: string;
  onBack: () => void;
  action?: React.ReactNode;
}) {
  return (
    <>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
        <Ionicons name="chevron-back" size={14} color={colors.textSecondary} />
        <Text style={styles.backLabel}>Back</Text>
      </Pressable>
      <View style={styles.titleRow}>
        <Text style={styles.screenTitle}>{title}</Text>
        {action}
      </View>
    </>
  );
}

export function NotificationsScreen({ navigation }: NotificationsProps) {
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [items, setItems] = useState<NotificationItemDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingIds, setMarkingIds] = useState<Set<string>>(() => new Set());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const loadRequestId = useRef(0);

  const loadNotifications = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    setStatus("loading");
    setErrorMessage(null);
    try {
      const page = await notificationsApi.listNotifications(filter);
      if (requestId !== loadRequestId.current) return;
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setStatus("success");
      void notificationsApi
        .getUnreadCount()
        .then((count) => {
          if (requestId === loadRequestId.current) setUnreadCount(count);
        })
        .catch((error: unknown) => {
          console.error("Could not load unread notification count.", error);
        });
    } catch (error) {
      if (requestId !== loadRequestId.current) return;
      setErrorMessage(getErrorMessage(error));
      setStatus("error");
    }
  }, [filter]);

  useFocusEffect(
    useCallback(() => {
      void loadNotifications();
      return () => {
        loadRequestId.current += 1;
      };
    }, [loadNotifications]),
  );

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setActionError(null);
    try {
      const page = await notificationsApi.listNotifications(filter, nextCursor);
      setItems((current) => [...current, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (error) {
      setActionError(`Couldn't load more notifications. ${getErrorMessage(error)}`);
    } finally {
      setLoadingMore(false);
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    setActionError(null);
    try {
      const remainingUnread = await notificationsApi.markAllRead();
      const readAt = new Date().toISOString();
      setUnreadCount(remainingUnread);
      setItems((current) =>
        filter === "unread"
          ? []
          : current.map((item) => (item.isRead ? item : { ...item, isRead: true, readAt })),
      );
      if (filter === "unread") setNextCursor(null);
    } catch (error) {
      setActionError(`Couldn't mark notifications as read. ${getErrorMessage(error)}`);
    } finally {
      setMarkingAll(false);
    }
  };

  const markRead = async (item: NotificationItemDto) => {
    if (item.isRead || markingAll || markingIds.has(item.id)) return;
    setMarkingIds((current) => new Set(current).add(item.id));
    setActionError(null);
    try {
      await notificationsApi.markRead(item.id);
      setUnreadCount((count) => (count === null ? null : Math.max(0, count - 1)));
      if (filter === "unread") {
        setItems((current) => current.filter((entry) => entry.id !== item.id));
      } else {
        setItems((current) =>
          current.map((entry) =>
            entry.id === item.id ? { ...entry, isRead: true, readAt: new Date().toISOString() } : entry,
          ),
        );
      }
    } catch (error) {
      setActionError(`Couldn't mark this notification as read. ${getErrorMessage(error)}`);
    } finally {
      setMarkingIds((current) => {
        const updated = new Set(current);
        updated.delete(item.id);
        return updated;
      });
    }
  };

  return (
    <View style={styles.screen} testID="notifications-screen">
      <ScreenHeader
        title="Notifications"
        onBack={() => navigation.goBack()}
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: markingAll || unreadCount === 0 }}
            disabled={markingAll || unreadCount === 0}
            onPress={() => void markAllRead()}
            testID="mark-all-read"
          >
            <Text style={[styles.markAll, (markingAll || unreadCount === 0) && styles.disabledText]}>
              {markingAll ? "Marking…" : "Mark all as read"}
            </Text>
          </Pressable>
        }
      />
      <View style={styles.filters} accessibilityRole="tablist">
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: filter === "all" }}
          onPress={() => setFilter("all")}
          style={[styles.filterTab, filter === "all" && styles.selectedFilter]}
          testID="filter-all"
        >
          <Text style={[styles.filterText, filter === "all" && styles.selectedFilterText]}>All</Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: filter === "unread" }}
          onPress={() => setFilter("unread")}
          style={[styles.filterTab, filter === "unread" && styles.selectedFilter]}
          testID="filter-unread"
        >
          <Text style={[styles.filterText, filter === "unread" && styles.selectedFilterText]}>
            Unread
          </Text>
          {unreadCount !== null ? (
            <Text style={styles.unreadCount}>{unreadCount}</Text>
          ) : null}
        </Pressable>
      </View>
      <View style={styles.divider} />

      {actionError ? (
        <Text accessibilityRole="alert" style={styles.actionError}>
          {actionError}
        </Text>
      ) : null}
      {status === "loading" ? (
        <View style={styles.centered} testID="notifications-loading">
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : status === "error" ? (
        <ErrorState
          title={"We couldn't load notifications"}
          message={errorMessage ?? "Please try again."}
          onRetry={() => void loadNotifications()}
        />
      ) : items.length === 0 ? (
        <View style={styles.emptyState} testID="notifications-empty">
          <View style={styles.emptyIcon}>
            <Ionicons name="mail-unread-outline" size={27} color="#A3A3A3" />
          </View>
          <Text style={styles.emptyTitle}>No notifications</Text>
          <Text style={styles.emptyMessage}>You don’t have any notifications right now.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate("NotificationSettings")}
            style={styles.settingsButton}
          >
            <Text style={styles.settingsButtonText}>Notification settings</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          testID="notifications-list"
        >
          {items.map((item) => {
            const icon = categoryIcons[item.category];
            const isMarking = markingIds.has(item.id);
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}${item.isRead ? "" : ", unread"}`}
                accessibilityState={{ disabled: markingAll || isMarking }}
                disabled={markingAll || isMarking}
                onPress={() => void markRead(item)}
                style={styles.notificationRow}
                testID={`notification-${item.id}`}
              >
                <View style={[styles.notificationIcon, { backgroundColor: icon.background }]}>
                  <Ionicons name={icon.name} size={19} color={icon.color} />
                </View>
                <View style={styles.notificationContent}>
                  <Text style={styles.notificationTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.notificationBody} numberOfLines={2}>
                    {item.body}
                  </Text>
                  <Text style={styles.notificationTime}>{formatCreatedAt(item.createdAt)}</Text>
                </View>
                {!item.isRead ? <View style={styles.unreadDot} /> : null}
              </Pressable>
            );
          })}
          {nextCursor ? (
            <Pressable
              accessibilityRole="button"
              disabled={loadingMore}
              onPress={() => void loadMore()}
              style={styles.loadMoreButton}
              testID="load-more-notifications"
            >
              {loadingMore ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Text style={styles.loadMoreText}>Load more</Text>
              )}
            </Pressable>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

export function NotificationSettingsScreen({ navigation }: NotificationSettingsProps) {
  const [preferences, setPreferences] = useState<NotificationPreferencesDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savingCategories, setSavingCategories] = useState<Set<NotificationCategory>>(
    () => new Set(),
  );
  const loadRequestId = useRef(0);

  const loadPreferences = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setErrorMessage(null);
    try {
      const result = await notificationsApi.getPreferences();
      if (requestId === loadRequestId.current) setPreferences(result);
    } catch (error) {
      if (requestId === loadRequestId.current) setErrorMessage(getErrorMessage(error));
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadPreferences();
      return () => {
        loadRequestId.current += 1;
      };
    }, [loadPreferences]),
  );

  const updatePreference = async (
    category: NotificationCategory,
    channel: "inAppEnabled" | "emailEnabled",
    value: boolean,
  ) => {
    setSavingCategories((current) => new Set(current).add(category));
    setErrorMessage(null);
    try {
      const updated = await notificationsApi.updatePreference(category, { [channel]: value });
      setPreferences((current) => (current ? { ...current, [category]: updated } : current));
    } catch (error) {
      setErrorMessage(`Couldn't update ${categoryLabels[category].toLowerCase()}. ${getErrorMessage(error)}`);
    } finally {
      setSavingCategories((current) => {
        const updated = new Set(current);
        updated.delete(category);
        return updated;
      });
    }
  };

  return (
    <View style={styles.screen} testID="notification-settings-screen">
      <ScreenHeader title="Notification settings" onBack={() => navigation.goBack()} />
      <Text style={styles.settingsIntro}>
        Choose how you’d like to receive each type of notification.
      </Text>
      {errorMessage && preferences ? (
        <Text accessibilityRole="alert" style={styles.actionError}>
          {errorMessage}
        </Text>
      ) : null}
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : errorMessage && !preferences ? (
        <ErrorState
          title={"We couldn't load notification settings"}
          message={errorMessage}
          onRetry={() => void loadPreferences()}
        />
      ) : preferences ? (
        <ScrollView contentContainerStyle={styles.settingsList}>
          {notificationCategories.map((category) => {
            const preference = preferences[category];
            const saving = savingCategories.has(category);
            return (
              <View key={category} style={styles.preferenceCard}>
                <Text style={styles.categoryTitle}>{categoryLabels[category]}</Text>
                <View style={styles.preferenceRow}>
                  <View style={styles.preferenceCopy}>
                    <Text style={styles.preferenceLabel}>In-app</Text>
                    <Text style={styles.preferenceDescription}>Show in your notifications inbox</Text>
                  </View>
                  <Switch
                    accessibilityLabel={`In-app for ${categoryLabels[category]}`}
                    disabled={saving}
                    onValueChange={(value) =>
                      void updatePreference(category, "inAppEnabled", value)
                    }
                    value={preference.inAppEnabled}
                    trackColor={{ false: "#D1D5DB", true: colors.primary }}
                  />
                </View>
                <View style={styles.preferenceRow}>
                  <View style={styles.preferenceCopy}>
                    <Text style={styles.preferenceLabel}>Email</Text>
                    <Text style={styles.preferenceDescription}>Send updates to your email</Text>
                  </View>
                  <Switch
                    accessibilityLabel={`Email for ${categoryLabels[category]}`}
                    disabled={saving}
                    onValueChange={(value) =>
                      void updatePreference(category, "emailEnabled", value)
                    }
                    value={preference.emailEnabled}
                    trackColor={{ false: "#D1D5DB", true: colors.primary }}
                  />
                </View>
              </View>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  backButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.sm,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  backLabel: { ...typography.caption, color: colors.textSecondary },
  titleRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  screenTitle: { ...typography.sectionTitle, color: colors.text },
  markAll: { ...typography.caption, color: colors.primary, textDecorationLine: "underline" },
  disabledText: { color: colors.textTertiary },
  filters: { flexDirection: "row", alignItems: "stretch", gap: spacing.lg },
  filterTab: {
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
    paddingHorizontal: spacing.xs,
  },
  selectedFilter: { borderBottomColor: "#C9A7FF" },
  filterText: { ...typography.caption, color: colors.textSecondary },
  selectedFilterText: { color: colors.primary },
  unreadCount: {
    minWidth: 17,
    overflow: "hidden",
    borderRadius: radius.pill,
    backgroundColor: "#F3F4F6",
    color: colors.textSecondary,
    fontSize: 10,
    lineHeight: 16,
    textAlign: "center",
  },
  divider: { height: 1, backgroundColor: "#ECECEC" },
  listContent: { paddingBottom: spacing.xl },
  notificationRow: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F1F1",
    paddingVertical: spacing.md,
  },
  notificationIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  notificationContent: { flex: 1, gap: 2 },
  notificationTitle: { ...typography.caption, color: colors.text, fontWeight: "600" },
  notificationBody: { color: "#616161", fontSize: 11, lineHeight: 15 },
  notificationTime: { color: colors.textTertiary, fontSize: 10, lineHeight: 14, marginTop: 1 },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    marginTop: spacing.sm,
  },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: spacing.xxxl },
  emptyIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: "#E5E5E5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.lg,
  },
  emptyTitle: { ...typography.bodyMedium, color: colors.text, marginBottom: spacing.xs },
  emptyMessage: { ...typography.caption, color: colors.textSecondary, textAlign: "center" },
  settingsButton: {
    marginTop: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  settingsButtonText: { ...typography.caption, color: colors.textSecondary },
  actionError: { ...typography.caption, color: colors.danger, paddingVertical: spacing.sm },
  loadMoreButton: {
    alignSelf: "center",
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  loadMoreText: { ...typography.bodyMedium, color: colors.primary },
  settingsIntro: { ...typography.body, color: colors.textSecondary, marginBottom: spacing.md },
  settingsList: { gap: spacing.md, paddingBottom: spacing.xxl },
  preferenceCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  categoryTitle: { ...typography.bodyMedium, color: colors.text, marginBottom: spacing.sm },
  preferenceRow: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: "#F1F1F1",
  },
  preferenceCopy: { flex: 1, gap: 2 },
  preferenceLabel: { ...typography.caption, color: colors.text },
  preferenceDescription: { color: colors.textSecondary, fontSize: 11, lineHeight: 15 },
});
