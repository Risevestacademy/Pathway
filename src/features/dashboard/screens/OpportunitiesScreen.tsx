import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import type { RootStackParamList } from "@app/navigation/types";
import { ApiRequestError } from "@shared/api/client";
import { Card } from "@shared/components/Card";
import { EmptyState } from "@shared/components/EmptyState";
import { ErrorState } from "@shared/components/ErrorState";
import { PrimaryButton } from "@shared/components/PrimaryButton";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { useAuth } from "@features/auth/context/AuthContext";
import { DashboardScreenFrame } from "../components/DashboardScreenFrame";
import { skillsAssessmentApi } from "../api/skillsAssessmentApi";
import { opportunitiesApi, type OpportunityListParams } from "../api/opportunitiesApi";
import { notificationsApi } from "../api/notificationsApi";
import { useActivePathway } from "../hooks/useDashboardQueries";
import type { OpportunityDetailDto, OpportunitySummaryDto, OpportunityType } from "../types/opportunity";
import { navigateToDashboardTab } from "../navigation";

type ListProps = NativeStackScreenProps<RootStackParamList, "Opportunities">;
type DetailProps = NativeStackScreenProps<RootStackParamList, "OpportunityDetail">;
type OpportunityTypeFilter = OpportunityType | null;

const PAGE_SIZE = 20;
const TYPE_FILTERS: { label: string; type: OpportunityTypeFilter }[] = [
  { label: "All", type: null },
  { label: "Internships", type: "INTERNSHIP" },
  { label: "Jobs", type: "JOB" },
  { label: "Fellowships", type: "FELLOWSHIP" },
  { label: "Hackathons", type: "HACKATHON" },
  { label: "Scholarships", type: "SCHOLARSHIP" },
  { label: "Programmes", type: "PROGRAMME" },
];

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "Please sign in again to continue.";
    if (error.status === 0 && error.kind === "network") {
      return "Check your internet connection and try again.";
    }
    if (error.status === 404) return "This opportunity is no longer available.";
  }
  return "We couldn't load opportunities. Please try again.";
}

function getSaveErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (error instanceof ApiRequestError && error.status === 404) {
    return "This opportunity is no longer available to save.";
  }
  return "We couldn't update your saved opportunities. Please try again.";
}

function formatType(type: OpportunityType): string {
  switch (type) {
    case "INTERNSHIP":
      return "Internship";
    case "JOB":
      return "Job";
    case "FELLOWSHIP":
      return "Fellowship";
    case "HACKATHON":
      return "Hackathon";
    case "SCHOLARSHIP":
      return "Scholarship";
    case "PROGRAMME":
      return "Programme";
  }
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function deadlineLabel(opportunity: Pick<OpportunitySummaryDto, "status" | "deadline">): string {
  if (opportunity.status === "CLOSED") return "Closed";
  if (!opportunity.deadline) return "No deadline";
  const days = Math.ceil((new Date(opportunity.deadline).getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "Closes today";
  if (days === 1) return "Closes tomorrow";
  if (opportunity.status === "CLOSING_SOON" || days <= 7) return `Closes in ${days} days`;
  return `Deadline ${formatDate(opportunity.deadline)}`;
}

function skillStatuses(assessment: Awaited<ReturnType<typeof skillsAssessmentApi.getAssessment>> | null) {
  const statuses = new Map<string, "HAVE" | "DONT_HAVE" | "NOT_SURE">();
  assessment?.stages.forEach((stage) => {
    stage.skills.forEach((skill) => statuses.set(skill.skillName.trim().toLowerCase(), skill.status));
  });
  return statuses;
}

export function OpportunitiesScreen({ navigation, route }: ListProps) {
  const { state } = useAuth();
  const userId = state.status === "authenticated" ? state.user.id : "anonymous";
  const activeQuery = useActivePathway(userId);
  const activeCareerId = activeQuery.activePathway?.career?.id ?? null;
  const routeCareerId = route.params?.careerId ?? null;
  const routeExcludeId = route.params?.excludeId;
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState<OpportunityTypeFilter>(null);
  const [matchesMyPathwayChoice, setMatchesMyPathwayChoice] = useState<boolean | null>(null);
  const [ignoreRouteFilter, setIgnoreRouteFilter] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [savedFilterDraft, setSavedFilterDraft] = useState(false);
  const [newRoleAlertsEnabled, setNewRoleAlertsEnabled] = useState(false);
  const [updatingRoleAlerts, setUpdatingRoleAlerts] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [listState, setListState] = useState<{
    key: string;
    items: OpportunitySummaryDto[];
    page: number;
    hasMore: boolean;
    loadingMore: boolean;
    errorMessage: string | null;
  } | null>(null);
  const [assessmentState, setAssessmentState] = useState<{
    careerId: string;
    data: Awaited<ReturnType<typeof skillsAssessmentApi.getAssessment>>;
  } | null>(null);
  const [assessmentErrorCareerId, setAssessmentErrorCareerId] = useState<string | null>(null);
  const requestVersion = useRef(0);
  const matchesMyPathway =
    matchesMyPathwayChoice ?? (routeCareerId === null && activeCareerId !== null);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    if (!activeCareerId) return;
    let isCurrent = true;
    skillsAssessmentApi
      .getAssessment()
      .then((result) => {
        if (isCurrent) setAssessmentState({ careerId: activeCareerId, data: result });
      })
      .catch(() => {
        if (isCurrent) setAssessmentErrorCareerId(activeCareerId);
      });
    return () => {
      isCurrent = false;
    };
  }, [activeCareerId]);

  const careerId = matchesMyPathway
    ? activeCareerId
    : ignoreRouteFilter
      ? null
      : routeCareerId;
  const excludeId = matchesMyPathway || ignoreRouteFilter ? undefined : routeExcludeId;
  const requestParams = useMemo<OpportunityListParams>(
    () => ({
      ...(type ? { type } : {}),
      ...(careerId ? { careerId } : {}),
      ...(excludeId ? { excludeId } : {}),
      ...(search ? { search } : {}),
      ...(savedOnly ? { saved: true } : {}),
      page: 1,
      limit: PAGE_SIZE,
    }),
    [careerId, excludeId, savedOnly, search, type],
  );

  const queryKey = JSON.stringify([requestParams, retryVersion]);
  const currentListState = listState?.key === queryKey ? listState : null;
  const items = currentListState?.items ?? [];
  const loading = currentListState === null;
  const loadingMore = currentListState?.loadingMore ?? false;
  const errorMessage = currentListState?.errorMessage ?? null;
  const hasMore = currentListState?.hasMore ?? false;
  const assessment =
    assessmentState?.careerId === activeCareerId ? assessmentState.data : null;
  const assessmentUnavailable =
    activeCareerId !== null && assessmentErrorCareerId === activeCareerId;

  useEffect(() => {
    let isCurrent = true;
    const version = ++requestVersion.current;
    opportunitiesApi
      .list(requestParams)
      .then((result) => {
        if (!isCurrent) return;
        setListState({
          key: queryKey,
          items: result,
          page: 1,
          hasMore: result.length === PAGE_SIZE,
          loadingMore: false,
          errorMessage: null,
        });
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setListState({
          key: queryKey,
          items: [],
          page: 1,
          hasMore: false,
          loadingMore: false,
          errorMessage: getErrorMessage(error),
        });
      });
    return () => {
      isCurrent = false;
      if (requestVersion.current === version) requestVersion.current += 1;
    };
  }, [queryKey, requestParams]);

  const loadMore = async () => {
    if (!currentListState || loadingMore || !hasMore) return;
    const version = requestVersion.current;
    const nextPage = currentListState.page + 1;
    setListState({ ...currentListState, loadingMore: true });
    try {
      const result = await opportunitiesApi.list({ ...requestParams, page: nextPage });
      if (requestVersion.current !== version) return;
      setListState((current) =>
        current?.key === queryKey
          ? {
              ...current,
              items: [...current.items, ...result],
              page: nextPage,
              hasMore: result.length === PAGE_SIZE,
              loadingMore: false,
              errorMessage: null,
            }
          : current,
      );
    } catch (error) {
      if (requestVersion.current === version) {
        setListState((current) =>
          current?.key === queryKey
            ? { ...current, loadingMore: false, errorMessage: getErrorMessage(error) }
            : current,
        );
      }
    }
  };

  const toggleSaved = async (item: OpportunitySummaryDto) => {
    if (savingId) return;
    setSavingId(item.id);
    try {
      if (item.isSaved) await opportunitiesApi.unsave(item.id);
      else await opportunitiesApi.save(item.id);
      setListState((current) =>
        current?.key === queryKey
          ? {
              ...current,
              items: current.items.flatMap((entry) => {
                if (entry.id !== item.id) return [entry];
                if (savedOnly && item.isSaved) return [];
                return [{ ...entry, isSaved: !item.isSaved }];
              }),
            }
          : current,
      );
    } catch (error) {
      setListState((current) =>
        current?.key === queryKey
          ? { ...current, errorMessage: getSaveErrorMessage(error) }
          : current,
      );
    } finally {
      setSavingId(null);
    }
  };

  const statuses = useMemo(() => skillStatuses(assessment), [assessment]);

  const enableNewRoleAlerts = async () => {
    if (updatingRoleAlerts) return;
    setUpdatingRoleAlerts(true);
    try {
      await notificationsApi.updatePreference("NEW_OPENINGS", { inAppEnabled: true });
      setNewRoleAlertsEnabled(true);
      Alert.alert("You're all set", "We'll let you know when new roles are available.");
    } catch {
      Alert.alert("Couldn't turn on alerts", "Please try again in notification settings.");
    } finally {
      setUpdatingRoleAlerts(false);
    }
  };

  return (
    <DashboardScreenFrame
      activeTab="Opportunities"
      onSelectTab={(tab) => navigateToDashboardTab(navigation, tab)}
    >
      <ScrollView
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.pageTitle}>Opportunities</Text>
        <Text style={styles.pageSubtitle}>Openings that fit your path. Verified opportunities.</Text>
        <View style={styles.searchRow}>
          <View style={styles.searchInputWrap}>
            <Ionicons name="search-outline" size={17} color={colors.textTertiary} />
            <TextInput
              accessibilityLabel="Search opportunities"
              onChangeText={setSearchText}
              placeholder="Search openings"
              placeholderTextColor={colors.textTertiary}
              returnKeyType="search"
              style={styles.searchInput}
              value={searchText}
            />
            {searchText.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setSearchText("")}
              >
                <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Opportunity filters"
            onPress={() => {
              setSavedFilterDraft(savedOnly);
              setFilterModalVisible(true);
            }}
            style={[styles.filterButton, savedOnly && styles.filterButtonSelected]}
            testID="opportunity-filter-button"
          >
            <Ionicons name="options-outline" size={18} color={colors.surface} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          style={styles.filterScroll}
          contentContainerStyle={styles.filterChips}
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          testID="opportunity-filter-chips"
        >
          <FilterChip
            label="All"
            selected={!careerId && !type}
            onPress={() => {
              setType(null);
              setMatchesMyPathwayChoice(false);
              setIgnoreRouteFilter(true);
            }}
          />
          <FilterChip
            label="Matches my pathway"
            selected={matchesMyPathway}
            disabled={!activeCareerId}
            onPress={() => {
              setMatchesMyPathwayChoice(!matchesMyPathway);
              setIgnoreRouteFilter(true);
              setType(null);
            }}
          />
          {TYPE_FILTERS.filter((filter) => filter.type !== null).map((filter) => (
            <FilterChip
              key={filter.type}
              label={filter.label}
              selected={type === filter.type}
              onPress={() => {
                setMatchesMyPathwayChoice(false);
                setType((current) => (current === filter.type ? null : filter.type));
              }}
            />
          ))}
        </ScrollView>

        {savedOnly ? <Text style={styles.activeFilter}>Showing saved opportunities</Text> : null}
        {errorMessage && items.length > 0 ? (
          <Text accessibilityRole="alert" style={styles.inlineError}>
            {errorMessage}
          </Text>
        ) : null}
        {loading ? (
          <View style={styles.loadingState}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.bodyText}>Loading opportunities…</Text>
          </View>
        ) : errorMessage && items.length === 0 ? (
          <ErrorState
            title={"We couldn't load opportunities"}
            message={errorMessage}
            onRetry={() => setRetryVersion((version) => version + 1)}
          />
        ) : items.length === 0 ? (
          matchesMyPathway && !savedOnly && !search && !type ? (
            <View style={styles.pathwayEmptyState}>
              <View style={styles.emptyIconWrap}>
                <Ionicons name="briefcase" size={38} color={colors.success} />
              </View>
              <Text style={styles.emptyTitle}>No openings match your pathway yet</Text>
              <Text style={styles.emptyMessage}>
                We add listings as employers confirm them. Finish a few more steps and we will show roles that fit.
              </Text>
              <PrimaryButton
                title={newRoleAlertsEnabled ? "Alerts are on" : "Notify me about new roles"}
                loading={updatingRoleAlerts}
                disabled={newRoleAlertsEnabled}
                onPress={() => void enableNewRoleAlerts()}
              />
            </View>
          ) : (
            <EmptyState
              icon="briefcase-outline"
              title={savedOnly ? "No saved opportunities yet" : "No opportunities found"}
              message={savedOnly ? "Save an opportunity to keep it handy here." : "Try changing your search or filters to find more opportunities."}
            />
          )
        ) : (
          <View style={styles.opportunityList}>
            {items.map((item) => (
              <OpportunityCard
                key={item.id}
                item={item}
                skillStatuses={statuses}
                canCompareSkills={assessment !== null}
                saving={savingId === item.id}
                onPress={() =>
                  navigation.navigate("OpportunityDetail", {
                    opportunityId: item.id,
                    isSaved: item.isSaved,
                  })
                }
                onToggleSaved={() => void toggleSaved(item)}
              />
            ))}
            {hasMore ? (
              <PrimaryButton
                title={loadingMore ? "Loading…" : "See more opportunities"}
                disabled={loadingMore}
                loading={loadingMore}
                onPress={() => void loadMore()}
              />
            ) : null}
          </View>
        )}
        {assessmentUnavailable ? (
          <Text style={styles.assessmentNote}>Skill matching is unavailable right now.</Text>
        ) : null}
      </ScrollView>
      <Modal
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}
        transparent
        visible={filterModalVisible}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.filterSheet}>
            <View style={styles.modalHeading}>
              <Text style={styles.modalTitle}>Filters</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close filters"
                onPress={() => setFilterModalVisible(false)}
              >
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={styles.savedFilterRow}>
              <View style={styles.flex}>
                <Text style={styles.savedFilterTitle}>Saved opportunities</Text>
                <Text style={styles.bodyText}>Show only listings you have saved.</Text>
              </View>
              <Switch
                accessibilityLabel="Show only saved opportunities"
                onValueChange={setSavedFilterDraft}
                thumbColor={savedFilterDraft ? colors.primary : colors.surface}
                trackColor={{ false: colors.border, true: colors.primarySoft }}
                value={savedFilterDraft}
              />
            </View>
            <PrimaryButton
              title="Show results"
              onPress={() => {
                setSavedOnly(savedFilterDraft);
                setFilterModalVisible(false);
              }}
            />
          </View>
        </View>
      </Modal>
    </DashboardScreenFrame>
  );
}

function FilterChip({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected, disabled: disabled ?? false }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.filterChip, selected && styles.filterChipSelected, disabled && styles.disabled]}
    >
      <Text style={[styles.filterChipText, selected && styles.filterChipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

function OpportunityCard({
  item,
  skillStatuses,
  canCompareSkills,
  saving,
  onPress,
  onToggleSaved,
}: {
  item: OpportunitySummaryDto;
  skillStatuses: Map<string, "HAVE" | "DONT_HAVE" | "NOT_SURE">;
  canCompareSkills: boolean;
  saving: boolean;
  onPress: () => void;
  onToggleSaved: () => void;
}) {
  const matchedCount =
    item.skills?.filter((skill) => skillStatuses.get(skill.name.trim().toLowerCase()) === "HAVE")
      .length ?? 0;
  return (
    <Card style={styles.opportunityCard}>
      <View style={styles.cardTopRow}>
        <View style={styles.badges}>
          <Text style={styles.typeBadge}>{formatType(item.type)}</Text>
          <Text
            style={[
              styles.deadlineBadge,
              item.status === "CLOSING_SOON" && styles.closingBadge,
            ]}
          >
            {deadlineLabel(item)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.isSaved ? `Unsave ${item.title}` : `Save ${item.title}`}
          accessibilityState={{ selected: item.isSaved ?? false, disabled: saving }}
          disabled={saving}
          onPress={onToggleSaved}
          style={styles.saveButton}
          testID={`save-opportunity-${item.id}`}
        >
          <Ionicons
            name={item.isSaved ? "heart" : "heart-outline"}
            size={19}
            color={item.isSaved ? colors.primary : colors.textTertiary}
          />
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" onPress={onPress}>
        <Text style={styles.opportunityTitle}>{item.title}</Text>
        <Text style={styles.opportunityMeta}>
          {item.organisation} · {item.location}
        </Text>
        {item.summary ? (
          <Text numberOfLines={2} style={styles.summaryText}>
            {item.summary}
          </Text>
        ) : null}
        {canCompareSkills && item.skills && item.skills.length > 0 ? (
          <View style={styles.matchWrap}>
            <Text style={styles.matchText}>
              You have {matchedCount} of {item.skills.length} skills they ask for
            </Text>
            <View style={styles.matchTrack}>
              <View
                style={[
                  styles.matchFill,
                  { width: `${(matchedCount / item.skills.length) * 100}%` },
                ]}
              />
            </View>
          </View>
        ) : null}
      </Pressable>
    </Card>
  );
}

export function OpportunityDetailScreen({ navigation, route }: DetailProps) {
  const { state } = useAuth();
  const userId = state.status === "authenticated" ? state.user.id : "anonymous";
  const activeQuery = useActivePathway(userId);
  const activeCareerId = activeQuery.activePathway?.career?.id ?? null;
  const [detailState, setDetailState] = useState<{
    key: string;
    opportunity: OpportunityDetailDto | null;
    errorMessage: string | null;
  } | null>(null);
  const [isSaved, setIsSaved] = useState(route.params.isSaved ?? false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [assessmentState, setAssessmentState] = useState<{
    careerId: string;
    data: Awaited<ReturnType<typeof skillsAssessmentApi.getAssessment>>;
  } | null>(null);
  const [assessmentErrorCareerId, setAssessmentErrorCareerId] = useState<string | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);

  const detailKey = JSON.stringify([
    route.params.opportunityId,
    route.params.isSaved,
    retryVersion,
  ]);
  const currentDetailState = detailState?.key === detailKey ? detailState : null;
  const opportunity = currentDetailState?.opportunity ?? null;
  const loading = currentDetailState === null;
  const errorMessage = currentDetailState?.errorMessage ?? null;
  const assessment =
    assessmentState?.careerId === activeCareerId ? assessmentState.data : null;
  const assessmentUnavailable =
    activeCareerId !== null && assessmentErrorCareerId === activeCareerId;

  useEffect(() => {
    let isCurrent = true;
    opportunitiesApi
      .getById(route.params.opportunityId)
      .then((result) => {
        if (isCurrent) {
          setIsSaved(result.isSaved ?? route.params.isSaved ?? false);
          setDetailState({ key: detailKey, opportunity: result, errorMessage: null });
        }
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setDetailState({
            key: detailKey,
            opportunity: null,
            errorMessage: getErrorMessage(error),
          });
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [detailKey, route.params.opportunityId, route.params.isSaved]);

  useEffect(() => {
    if (!activeCareerId) return;
    let isCurrent = true;
    skillsAssessmentApi
      .getAssessment()
      .then((result) => {
        if (isCurrent) setAssessmentState({ careerId: activeCareerId, data: result });
      })
      .catch(() => {
        if (isCurrent) setAssessmentErrorCareerId(activeCareerId);
      });
    return () => {
      isCurrent = false;
    };
  }, [activeCareerId]);

  const statuses = useMemo(() => skillStatuses(assessment), [assessment]);

  const toggleSaved = async () => {
    setSaving(true);
    setActionError(null);
    try {
      if (isSaved) await opportunitiesApi.unsave(route.params.opportunityId);
      else await opportunitiesApi.save(route.params.opportunityId);
      setIsSaved(!isSaved);
    } catch (error) {
      setActionError(getSaveErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const apply = async () => {
    if (!opportunity) return;
    try {
      await Linking.openURL(opportunity.applyUrl);
    } catch {
      setActionError("We couldn't open the application link. Please try again.");
    }
  };

  const similarRoles = () => {
    const careerId = opportunity?.careers[0]?.id;
    if (!careerId || !opportunity) return;
    navigation.navigate("Opportunities", { careerId, excludeId: opportunity.id });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.detailSafe} edges={["top", "bottom"]}>
        <BackButton onPress={() => navigation.goBack()} />
        <View style={styles.loadingState}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.bodyText}>Loading opportunity…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (errorMessage || !opportunity) {
    return (
      <SafeAreaView style={styles.detailSafe} edges={["top", "bottom"]}>
        <BackButton onPress={() => navigation.goBack()} />
        <ErrorState
          title={"We couldn't load this opportunity"}
          message={errorMessage ?? "Please try again."}
          onRetry={() => setRetryVersion((version) => version + 1)}
        />
      </SafeAreaView>
    );
  }

  const closed = opportunity.status === "CLOSED";
  return (
    <SafeAreaView style={styles.detailSafe} edges={["top", "bottom"]}>
      <ScrollView
        contentContainerStyle={styles.detailContent}
        showsVerticalScrollIndicator={false}
      >
        <BackButton onPress={() => navigation.goBack()} />
        {closed ? (
          <View style={styles.closedBanner}>
            <Text style={styles.closedTitle}>
              Applications closed{opportunity.deadline ? ` on ${formatDate(opportunity.deadline)}` : ""}
            </Text>
            <Text style={styles.closedText}>
              We kept this page so you can see what they asked for. Look at similar roles that are
              still open.
            </Text>
          </View>
        ) : null}
        <View style={styles.detailBadges}>
          <Text style={styles.typeBadge}>{formatType(opportunity.type)}</Text>
          <Text style={[styles.deadlineBadge, closed && styles.closedBadge]}>
            {closed ? "Closed" : deadlineLabel(opportunity)}
          </Text>
        </View>
        <Text style={styles.detailTitle}>{opportunity.title}</Text>
        <Text style={styles.detailOrganisation}>{opportunity.organisation}</Text>

        <Card style={styles.infoCard}>
          <InfoRow label="Location" value={opportunity.location || "Not specified"} />
          <InfoRow label="Length" value={opportunity.duration ?? "Not specified"} />
          <InfoRow label="Pay" value={opportunity.pay ?? "Not specified"} />
          <InfoRow
            label="Apply by"
            value={opportunity.deadline ? formatDate(opportunity.deadline) : "No deadline"}
          />
          {opportunity.startDate ? (
            <InfoRow label="Starts" value={formatDate(opportunity.startDate)} />
          ) : null}
        </Card>

        <Card style={styles.detailCard}>
          <Text style={styles.sectionTitle}>What they asked for</Text>
          <Text style={styles.sectionCaption}>Compared with the skills in your profile.</Text>
          {opportunity.skills.length === 0 ? (
            <Text style={styles.bodyText}>No specific skills were listed.</Text>
          ) : (
            opportunity.skills.map((skill) => {
              const status = statuses.get(skill.name.trim().toLowerCase());
              const label =
                status === "HAVE"
                  ? "You have this"
                  : status === "DONT_HAVE"
                    ? "Not yet"
                    : status === "NOT_SURE"
                      ? "Not sure"
                      : "Not assessed";
              return (
                <View key={skill.id} style={styles.skillRow}>
                  <Text style={styles.skillName}>{skill.name}</Text>
                  <Text
                    style={[
                      styles.skillStatus,
                      status === "HAVE" && styles.skillHave,
                    ]}
                  >
                    {label}
                  </Text>
                </View>
              );
            })
          )}
          {assessmentUnavailable ? (
            <Text style={styles.assessmentNote}>Your skill assessment couldn’t be loaded.</Text>
          ) : null}
        </Card>

        {opportunity.description ? (
          <Card style={styles.detailCard}>
            <Text style={styles.sectionTitle}>About the role</Text>
            <Text style={styles.bodyText}>{opportunity.description}</Text>
          </Card>
        ) : null}
        {opportunity.responsibilities.length > 0 ? (
          <Card style={styles.detailCard}>
            <Text style={styles.sectionTitle}>Responsibilities</Text>
            {opportunity.responsibilities.map((item, index) => (
              <Text key={`${index}-${item}`} style={styles.bulletText}>
                • {item}
              </Text>
            ))}
          </Card>
        ) : null}
        {opportunity.audience.length > 0 ? (
          <Card style={styles.detailCard}>
            <Text style={styles.sectionTitle}>Who should apply</Text>
            {opportunity.audience.map((item, index) => (
              <Text key={`${index}-${item}`} style={styles.bulletText}>
                • {item}
              </Text>
            ))}
          </Card>
        ) : null}
        {!closed && opportunity.careers.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={similarRoles}
            style={styles.moreLikeThis}
          >
            <Text style={styles.moreLikeThisText}>See more like this</Text>
          </Pressable>
        ) : null}
        {actionError ? (
          <Text accessibilityRole="alert" style={styles.inlineError}>
            {actionError}
          </Text>
        ) : null}
        <Text style={styles.verifiedNote}>
          Verified opportunity. Applications are submitted on the employer’s site.
        </Text>
      </ScrollView>
      <View style={styles.detailActions}>
        {closed ? (
          <PrimaryButton
            title="See similar roles"
            onPress={similarRoles}
            disabled={opportunity.careers.length === 0}
          />
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: isSaved, disabled: saving }}
              disabled={saving}
              onPress={() => void toggleSaved()}
              style={styles.saveOutlineButton}
            >
              <Text style={styles.saveOutlineText}>{isSaved ? "Saved" : "Save"}</Text>
            </Pressable>
            <View style={styles.applyButton}>
              <PrimaryButton title="Apply on their site" onPress={() => void apply()} />
            </View>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.backButton}>
      <Ionicons name="chevron-back" size={16} color={colors.textSecondary} />
      <Text style={styles.backText}>Back</Text>
    </Pressable>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  listContent: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm, flexGrow: 1 },
  pageTitle: { ...typography.sectionTitle, color: colors.text },
  pageSubtitle: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.sm },
  searchRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  searchInputWrap: {
    minHeight: 44,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, color: colors.text, ...typography.body, paddingVertical: spacing.sm },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  filterButtonSelected: { backgroundColor: colors.primaryDark },
  filterScroll: { flexGrow: 0, flexShrink: 0 },
  filterChips: { gap: spacing.sm, paddingVertical: spacing.sm, alignItems: "center" },
  filterChip: {
    minHeight: 30,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#F3F4F6",
  },
  filterChipSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  filterChipText: { ...typography.caption, color: colors.textSecondary },
  filterChipTextSelected: { color: colors.primaryDark, fontWeight: "600" },
  disabled: { opacity: 0.45 },
  activeFilter: { ...typography.caption, color: colors.primaryDark },
  opportunityList: { gap: spacing.sm, paddingTop: spacing.xs },
  opportunityCard: { padding: spacing.md, marginBottom: 0 },
  cardTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  badges: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" },
  typeBadge: {
    ...typography.caption,
    color: colors.primaryDark,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    overflow: "hidden",
  },
  deadlineBadge: {
    ...typography.caption,
    color: colors.textSecondary,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    overflow: "hidden",
  },
  closingBadge: { color: "#B42318", backgroundColor: "#FEE4E2" },
  closedBadge: { color: colors.textSecondary, backgroundColor: colors.border },
  saveButton: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  opportunityTitle: { ...typography.bodyMedium, color: colors.text, marginTop: spacing.xs },
  opportunityMeta: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  summaryText: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.sm },
  matchWrap: { marginTop: spacing.sm, gap: spacing.xs },
  matchText: { ...typography.caption, color: colors.text },
  matchTrack: { height: 4, borderRadius: radius.pill, backgroundColor: colors.border },
  matchFill: { height: 4, borderRadius: radius.pill, backgroundColor: colors.success },
  loadingState: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xxxl },
  bodyText: { ...typography.body, color: colors.textSecondary },
  pathwayEmptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxxl,
    gap: spacing.md,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  emptyTitle: { ...typography.sectionTitle, color: colors.text, textAlign: "center", fontSize: 19 },
  emptyMessage: { ...typography.body, color: colors.textSecondary, textAlign: "center", marginBottom: spacing.sm },
  inlineError: { ...typography.caption, color: colors.danger },
  assessmentNote: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.sm },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(17,24,39,0.35)" },
  filterSheet: {
    backgroundColor: colors.surface,
    padding: spacing.xl,
    paddingBottom: spacing.xxxl,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    gap: spacing.xl,
  },
  modalHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { ...typography.sectionTitle, color: colors.text },
  savedFilterRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  savedFilterTitle: { ...typography.bodyMedium, color: colors.text, marginBottom: spacing.xs },
  flex: { flex: 1 },
  detailSafe: { flex: 1, backgroundColor: colors.surface },
  detailContent: { padding: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  backButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    marginBottom: spacing.xs,
  },
  backText: { ...typography.caption, color: colors.textSecondary },
  closedBanner: {
    backgroundColor: "#FFF7E8",
    borderColor: "#F6D28B",
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  closedTitle: { ...typography.caption, color: "#8A4B08", fontWeight: "700" },
  closedText: { ...typography.caption, color: "#8A4B08" },
  detailBadges: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  detailTitle: { ...typography.sectionTitle, color: colors.text, fontSize: 20 },
  detailOrganisation: { ...typography.body, color: colors.textSecondary, marginTop: -spacing.sm },
  infoCard: { paddingVertical: spacing.xs, marginBottom: 0 },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  infoLabel: { ...typography.caption, color: colors.textSecondary },
  infoValue: { ...typography.caption, color: colors.text, textAlign: "right", flexShrink: 1 },
  detailCard: { padding: spacing.md, marginBottom: 0, gap: spacing.sm },
  sectionTitle: { ...typography.bodyMedium, color: colors.text },
  sectionCaption: { ...typography.caption, color: colors.textSecondary },
  skillRow: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  skillName: { ...typography.caption, color: colors.text, flex: 1 },
  skillStatus: {
    ...typography.caption,
    color: colors.textSecondary,
    backgroundColor: "#F3F4F6",
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    overflow: "hidden",
  },
  skillHave: { color: "#166534", backgroundColor: "#DCFCE7" },
  bulletText: { ...typography.body, color: colors.textSecondary, paddingLeft: spacing.xs },
  verifiedNote: { ...typography.caption, color: colors.textSecondary, paddingVertical: spacing.sm },
  moreLikeThis: { alignSelf: "center", paddingVertical: spacing.sm },
  moreLikeThisText: { ...typography.bodyMedium, color: colors.primary },
  detailActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  saveOutlineButton: {
    minHeight: 48,
    minWidth: 74,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  saveOutlineText: { ...typography.bodyMedium, color: colors.text },
  applyButton: { flex: 1 },
});
