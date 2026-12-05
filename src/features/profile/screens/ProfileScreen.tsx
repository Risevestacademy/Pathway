import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import Avatar from "@app/assets/icons/cutie.svg";
import type { RootStackParamList } from "@app/navigation/types";
import { authApi } from "@features/auth/api/authApi";
import { useAuth } from "@features/auth/context/AuthContext";
import { useOnboardingStore } from "@features/onboarding/store/onboardingStore";
import { PROFESSION_OPTIONS } from "@features/onboarding/types";
import { CAREER_LEVEL_LABELS } from "@shared/types/domain";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import {
  profileApi,
  type OnboardingOptionsDto,
  type ProfileDashboardDto,
} from "../api/profileApi";

type Props = NativeStackScreenProps<RootStackParamList, "Profile">;
type EditSection = "name" | "education" | "experience" | "skills" | "interests";

const CAREER_LEVELS = ["STUDENT", "RECENT_GRAD", "EARLY_CAREER"] as const;

export function ProfileScreen({ navigation }: Props) {
  const { state, updateUser } = useAuth();
  const user = state.status === "authenticated" ? state.user : null;
  const onboarding = useOnboardingStore();
  const [dashboard, setDashboard] = useState<ProfileDashboardDto | null>(null);
  const [options, setOptions] = useState<OnboardingOptionsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savingLevel, setSavingLevel] = useState(false);
  const [levelError, setLevelError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    const [userResult, dashboardResult, optionsResult] = await Promise.allSettled([
      authApi.getCurrentUser(),
      profileApi.getDashboard(),
      profileApi.getOnboardingOptions(),
    ]);
    if (userResult.status === "fulfilled") updateUser(userResult.value);
    if (dashboardResult.status === "fulfilled") setDashboard(dashboardResult.value);
    if (optionsResult.status === "fulfilled") setOptions(optionsResult.value);
    const failedResult =
      userResult.status === "rejected"
        ? userResult
        : dashboardResult.status === "rejected"
          ? dashboardResult
          : optionsResult.status === "rejected"
            ? optionsResult
            : null;
    if (failedResult) {
      setErrorMessage(
        failedResult.reason instanceof Error
          ? failedResult.reason.message
          : "Please try again.",
      );
    }
    setLoading(false);
  }, [updateUser]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openEditor = (section: EditSection) =>
    navigation.navigate("ProfileEdit", { section });

  const changeCareerLevel = async (careerStage: (typeof CAREER_LEVELS)[number]) => {
    if (!user || savingLevel || (user.careerStage ?? onboarding.level) === careerStage) return;
    setSavingLevel(true);
    setLevelError(null);
    try {
      const updated = await profileApi.updateProfile({ careerStage });
      updateUser(updated);
      onboarding.selectLevel(careerStage);
    } catch (error) {
      setLevelError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setSavingLevel(false);
    }
  };

  const fullName =
    user?.fullName?.trim() ||
    [user?.firstName, user?.lastName]
      .filter((name): name is string => Boolean(name?.trim()))
      .join(" ") ||
    "Your profile";
  const currentLevel = user?.careerStage ?? onboarding.level;
  const skills =
    user?.skills?.length ? user.skills.map((skill) => skill.name) : onboarding.skills;
  const interests =
    user?.careerInterests?.length
      ? user.careerInterests.map((field) => field.name)
      : onboarding.interests;
  const educationValue = user?.educationLevel ?? onboarding.highestQualification;
  const educationLevel =
    options?.educationLevels.find((option) => option.value === educationValue)?.label ??
    displayValue(educationValue);
  const courseOfStudy = user?.courseOfStudy ?? onboarding.fieldOfStudy;
  const workExperienceValue = user?.experienceYears ?? onboarding.yearsOfWork;
  const workExperience =
    options?.experienceOptions.find((option) => option.value === workExperienceValue)?.label ??
    displayValue(workExperienceValue);
  const internshipValue = user?.internshipCount ?? onboarding.internships;
  const internshipCount =
    options?.internshipOptions.find((option) => option.value === internshipValue)?.label ??
    displayValue(internshipValue);
  const profession = PROFESSION_OPTIONS.find(
    (option) => option.value === onboarding.profession,
  )?.label;
  const goals = user?.learningGoals ?? (onboarding.goal ? [onboarding.goal] : []);
  const weeklyTime = user?.weeklyTimeCommitment ?? onboarding.roadmapTime;
  const active = dashboard?.activePathway;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]} testID="profile-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <PageHeader title="Profile" onBack={() => navigation.goBack()} />
        <Text style={styles.privacyNote}>
          Only you can see this. It helps us suggest careers and skills for your work on Pathway.
        </Text>

        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Text accessibilityRole="alert" style={styles.errorText}>
              We couldn't refresh your profile. {errorMessage}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => void load()}>
              <Text style={styles.link}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.identityCard}>
          <View style={styles.identity}>
            {user?.avatarUrl ? (
              <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
            ) : (
              <Avatar width={48} height={48} />
            )}
            <View style={styles.identityText}>
              <Text numberOfLines={1} style={styles.name}>
                {fullName}
              </Text>
              <Text numberOfLines={1} style={styles.email}>
                {user?.email ?? ""}
              </Text>
            </View>
          </View>
          <ActionButton title="Edit name and photo" onPress={() => openEditor("name")} />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            active ? navigation.navigate("PathwayTab") : navigation.navigate("Catalogue")
          }
          style={styles.pathwayCard}
        >
          <Text style={styles.pathwayEyebrow}>Active pathway</Text>
          {loading && !dashboard ? (
            <ActivityIndicator color={colors.primary} style={styles.pathwayLoader} />
          ) : active ? (
            <>
              <Text style={styles.pathwayTitle}>{active.career.title}</Text>
              <Text style={styles.pathwayProgress}>
                {active.progress.completed} of {active.progress.total} steps complete
              </Text>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.min(100, Math.max(0, active.progress.percentage))}%` },
                  ]}
                />
              </View>
              <Text style={styles.pathwayAction}>Go to My Pathway  ›</Text>
            </>
          ) : (
            <>
              <Text style={styles.pathwayTitle}>Choose a pathway to get started</Text>
              <Text style={styles.pathwayAction}>Explore careers  ›</Text>
            </>
          )}
        </Pressable>

        <Text style={styles.sectionTitle}>Level</Text>
        <View style={styles.card}>
          {CAREER_LEVELS.map((level) => (
            <Pressable
              key={level}
              accessibilityRole="radio"
              accessibilityState={{
                checked: currentLevel === level,
                disabled: savingLevel,
              }}
              disabled={savingLevel}
              onPress={() => void changeCareerLevel(level)}
              style={[styles.levelRow, currentLevel === level && styles.selectedLevel]}
            >
              <View style={[styles.radio, currentLevel === level && styles.radioSelected]} />
              <Text style={styles.rowText}>{CAREER_LEVEL_LABELS[level]}</Text>
            </Pressable>
          ))}
          {savingLevel ? <ActivityIndicator color={colors.primary} /> : null}
          {levelError ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>
              Couldn&apos;t update career level. {levelError}
            </Text>
          ) : null}
          <Text style={styles.helper}>
            You can change this any time. It does not change careers you have saved.
          </Text>
        </View>

        <ProfileSection
          title="Education"
          action="Edit"
          onPress={() => openEditor("education")}
          lines={[
            [educationLevel, courseOfStudy].filter(Boolean).join(", "),
            user?.institution,
            user?.yearFinished ? `Finished ${user.yearFinished}` : null,
          ]}
        />
        <ProfileSection
          title="Experience"
          action="Edit"
          onPress={() => openEditor("experience")}
          lines={[
            workExperience ? `Work experience: ${workExperience}` : null,
            internshipCount ? `Internships: ${internshipCount}` : null,
          ]}
        />
        <ProfileSection title="Current profession" lines={[profession]} />
        <ProfileSection
          title="Skills"
          action="Edit"
          onPress={() => openEditor("skills")}
          tags={skills}
        />
        <ProfileSection
          title="Career interests"
          action="Edit"
          onPress={() => openEditor("interests")}
          tags={interests}
        />
        <ProfileSection title="Learning goals" lines={goals} />
        <ProfileSection title="Weekly time commitment" lines={[weeklyTime]} />
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate("ProfileSettings")}
          style={styles.settingsLink}
        >
          <Text style={styles.settingsLinkText}>Settings</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function PageHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <View style={styles.pageHeader}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
        <Text style={styles.backLabel}>‹  Back</Text>
      </Pressable>
      <Text style={styles.pageTitle}>{title}</Text>
    </View>
  );
}

function ActionButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.actionButton}>
      <Text style={styles.actionButtonText}>{title}</Text>
    </Pressable>
  );
}

function displayValue(value: string | null | undefined): string | null {
  if (!value) return null;
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ProfileSection({
  title,
  action,
  onPress,
  lines,
  tags,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
  lines?: (string | null | undefined)[];
  tags?: string[];
}) {
  return (
    <View style={styles.card}>
      <View style={styles.sectionHeader}>
        <Text style={styles.cardTitle}>{title}</Text>
        {action && onPress ? (
          <Pressable accessibilityRole="button" onPress={onPress}>
            <Text style={styles.link}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
      {tags?.length ? (
        <View style={styles.tags}>
          {tags.map((tag) => (
            <Text key={tag} style={styles.tag}>
              {tag}
            </Text>
          ))}
        </View>
      ) : null}
      {lines?.filter((line): line is string => Boolean(line?.trim())).map((line, index) => (
        <Text key={`${title}-${index}`} style={styles.sectionLine}>
          {line}
        </Text>
      ))}
      {!tags?.length && !lines?.some((line) => Boolean(line?.trim())) ? (
        <Text style={styles.emptyValue}>Not added yet</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },
  pageHeader: { gap: spacing.md, marginBottom: spacing.xs },
  backButton: {
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  backLabel: { ...typography.caption, color: colors.textSecondary },
  pageTitle: { ...typography.sectionTitle, color: colors.text },
  privacyNote: {
    ...typography.caption,
    color: colors.textSecondary,
    backgroundColor: "#F0F0F1",
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  errorBanner: {
    gap: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: "#FEF2F2",
    padding: spacing.md,
  },
  errorText: { ...typography.caption, color: colors.danger },
  identityCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  avatar: { width: 48, height: 48, borderRadius: radius.pill },
  identityText: { flex: 1 },
  name: { ...typography.bodyMedium, color: colors.text },
  email: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  actionButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginTop: spacing.md,
  },
  actionButtonText: { ...typography.caption, color: colors.text },
  pathwayCard: {
    borderRadius: radius.md,
    backgroundColor: "#F2EAFE",
    padding: spacing.md,
  },
  pathwayEyebrow: { ...typography.caption, color: colors.primaryDark },
  pathwayTitle: { ...typography.bodyMedium, color: colors.text, marginTop: spacing.sm },
  pathwayProgress: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  pathwayLoader: { alignSelf: "flex-start", marginTop: spacing.md },
  progressTrack: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: "#DDD0FA",
    overflow: "hidden",
    marginTop: spacing.sm,
  },
  progressFill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.primary },
  pathwayAction: { ...typography.caption, color: colors.text, marginTop: spacing.md },
  sectionTitle: { ...typography.label, color: colors.text, marginTop: spacing.xs },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
  levelRow: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
  },
  selectedLevel: { borderColor: colors.primary, backgroundColor: "#F6F0FF" },
  radio: {
    width: 15,
    height: 15,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.textTertiary,
  },
  radioSelected: { borderWidth: 4, borderColor: colors.primary },
  rowText: { ...typography.caption, color: colors.text },
  helper: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  inlineError: { ...typography.caption, color: colors.danger },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: { ...typography.caption, color: colors.text },
  link: { ...typography.caption, color: colors.primary },
  sectionLine: { ...typography.caption, color: colors.textSecondary },
  emptyValue: { ...typography.caption, color: colors.textTertiary },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  tag: {
    ...typography.caption,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  settingsLink: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  settingsLinkText: { ...typography.bodyMedium, color: colors.text },
  chevron: { color: colors.textSecondary, fontSize: 24 },
});
