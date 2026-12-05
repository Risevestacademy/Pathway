import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import OnboardIcon from "@app/assets/icons/onboard.svg";
import { SelectField } from "@shared/components/SelectField";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { usePathwayAnalytics } from "@shared/analytics/usePathwayAnalytics";
import type { RootStackParamList } from "@app/navigation/types";
import { TagInput } from "../components/TagInput";
import { SkillSelector } from "../components/SkillSelector";
import {
  GOAL_OPTIONS,
  INTERNSHIP_OPTIONS,
  PROFESSION_OPTIONS,
  ROADMAP_OPTIONS,
  YEARS_OF_WORK_OPTIONS,
} from "../types";
import { useOnboardingStore } from "../store/onboardingStore";
import { useAuth } from "@features/auth/context/AuthContext";
import { authApi } from "@features/auth/api/authApi";
import { authSessionManager } from "@features/auth/services/AuthSessionManager";
import { skillsAssessmentApi } from "@features/dashboard/api/skillsAssessmentApi";
import {
  profileApi,
  type OnboardingOptionsDto,
  type ProfileOptionDto,
  type ProfileSkillDto,
  type ProfileUpdate,
} from "@features/profile/api/profileApi";
import { mapInterestToSlug } from "../data/interestFieldMap";
import { markOnboardingComplete } from "../services/onboardingCompletion";

type Props = NativeStackScreenProps<RootStackParamList, "AboutYou">;

const SKILLS_LOAD_ERROR = "Could not load skills. Check your connection and try again.";

function normalizeLabel(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findMatchingOption(
  options: ProfileOptionDto[],
  selectedValue: string | null,
  localOptions: readonly { value: string; label: string }[],
): ProfileOptionDto | undefined {
  if (!selectedValue) return undefined;
  const local = localOptions.find((option) => option.value === selectedValue);
  const normalizedValue = normalizeLabel(selectedValue);
  const normalizedLabel = local ? normalizeLabel(local.label) : null;
  return options.find(
    (option) =>
      normalizeLabel(option.value) === normalizedValue ||
      (normalizedLabel !== null && normalizeLabel(option.label) === normalizedLabel),
  );
}

export function AboutYouScreen({ navigation }: Props) {
  const analytics = usePathwayAnalytics();
  const { updateUser, state } = useAuth();
  const {
    level,
    profession,
    setProfession,
    highestQualification,
    setHighestQualification,
    fieldOfStudy,
    setFieldOfStudy,
    yearsOfWork,
    setYearsOfWork,
    internships,
    setInternships,
    skills: selectedSkills,
    addSkill,
    removeSkill,
    interests,
    addInterest,
    removeInterest,
    goal,
    setGoal,
    roadmapTime,
    setRoadmapTime,
    markSkipped,
  } = useOnboardingStore();
  const [availableSkills, setAvailableSkills] = useState<ProfileSkillDto[]>([]);
  const [onboardingOptions, setOnboardingOptions] = useState<OnboardingOptionsDto | null>(null);
  const [skillsLoading, setSkillsLoading] = useState(true);
  const [skillsError, setSkillsError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    profileApi
      .getOnboardingOptions()
      .then((response) => {
        if (active) {
          setOnboardingOptions(response);
          setAvailableSkills(response.skills);
        }
      })
      .catch(() => {
        if (active) {
          setAvailableSkills([]);
          setSkillsError(SKILLS_LOAD_ERROR);
        }
      })
      .finally(() => {
        if (active) setSkillsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const persistAnswers = async (assertCurrentSession: () => void) => {
    const options = onboardingOptions ?? (await profileApi.getOnboardingOptions());
    assertCurrentSession();
    const update: ProfileUpdate = {};
    if (level) update.careerStage = level;

    if (highestQualification) {
      const education = findMatchingOption(
        options.educationLevels,
        highestQualification,
        options.educationLevels,
      );
      if (!education) {
        throw new Error("Your education level is no longer available. Please select it again.");
      }
      update.educationLevel = education.value;
    }
    if (fieldOfStudy?.trim()) update.courseOfStudy = fieldOfStudy.trim();

    if (yearsOfWork) {
      const experience = findMatchingOption(options.experienceOptions, yearsOfWork, YEARS_OF_WORK_OPTIONS);
      if (!experience) {
        throw new Error("Your experience option is no longer available. Please select it again.");
      }
      update.experienceYears = experience.value;
    }
    if (internships) {
      const internship = findMatchingOption(options.internshipOptions, internships, INTERNSHIP_OPTIONS);
      if (!internship) {
        throw new Error("Your internship option is no longer available. Please select it again.");
      }
      update.internshipCount = internship.value;
    }

    const goalLabel = GOAL_OPTIONS.find((option) => option.value === goal)?.label;
    if (goalLabel) update.learningGoals = [goalLabel];
    const timeLabel = ROADMAP_OPTIONS.find((option) => option.value === roadmapTime)?.label;
    if (timeLabel) update.weeklyTimeCommitment = timeLabel;

    const careerInterests = interests
      .map((interest) => {
        const mappedSlug = mapInterestToSlug(interest);
        return options.fields.find(
          (field) =>
            field.slug.toLowerCase() === interest.trim().toLowerCase() ||
            field.name.toLowerCase() === interest.trim().toLowerCase() ||
            (mappedSlug !== null && field.slug === mappedSlug),
        )?.slug;
      })
      .filter((slug): slug is string => Boolean(slug));
    if (careerInterests.length) {
      update.careerInterests = [...new Set(careerInterests)];
    }

    const selectedSkillIds = selectedSkills.map((name) =>
      options.skills.find((skill) => skill.name.toLowerCase() === name.trim().toLowerCase())?.id,
    );
    if (selectedSkillIds.some((id) => !id)) {
      throw new Error("One or more selected skills are no longer available. Please review them.");
    }

    if (Object.keys(update).length) {
      assertCurrentSession();
      const updatedUser = await profileApi.updateProfile(update);
      assertCurrentSession();
      updateUser(updatedUser);
    }
    const skillIds = selectedSkillIds.filter((id): id is string => id !== undefined);
    assertCurrentSession();
    await skillsAssessmentApi.replaceMySkills(skillIds);
    assertCurrentSession();
    const user = await authApi.getCurrentUser();
    assertCurrentSession();
    updateUser(user);
  };

  const showCareers = async () => {
    if (saving) return;
    if (state.status !== "authenticated") return;
    const ownerId = state.user.id;
    const sessionGeneration = authSessionManager.getSessionGeneration();
    const assertCurrentSession = () => {
      if (!authSessionManager.isCurrentSession(ownerId, sessionGeneration)) {
        throw new Error("Your session ended. Please sign in again.");
      }
    };
    setSaving(true);
    setSaveError(null);
    try {
      await persistAnswers(assertCurrentSession);
      assertCurrentSession();
      await markOnboardingComplete(ownerId);
      assertCurrentSession();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Please try again.");
      setSaving(false);
      return;
    }
    analytics.capture("onboarding_details_submitted", {
      has_profession: profession !== null,
      has_work_experience: yearsOfWork !== null,
      has_internship_experience: internships !== null,
      skill_count: selectedSkills.length,
      interest_count: interests.length,
      has_goal: goal !== null,
      has_roadmap_time: roadmapTime !== null,
    });
    analytics.logger.info("onboarding details completed", {
      skill_count: selectedSkills.length,
      interest_count: interests.length,
      status: "submitted",
    });
    navigation.reset({ index: 0, routes: [{ name: "Home" }] });
    setSaving(false);
  };

  const skip = async () => {
    if (saving || state.status !== "authenticated") return;
    const ownerId = state.user.id;
    const sessionGeneration = authSessionManager.getSessionGeneration();
    setSaving(true);
    setSaveError(null);
    try {
      await markOnboardingComplete(ownerId);
      if (!authSessionManager.isCurrentSession(ownerId, sessionGeneration)) {
        throw new Error("Your session ended. Please sign in again.");
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Please try again.");
      setSaving(false);
      return;
    }
    analytics.capture("onboarding_details_skipped", {
      completed_field_count:
        [profession, yearsOfWork, internships, goal, roadmapTime].filter(Boolean).length +
        selectedSkills.length +
        interests.length,
    });
    markSkipped();
    navigation.reset({ index: 0, routes: [{ name: "Home" }] });
    setSaving(false);
  };

  const toggleSkill = (skillName: string) => {
    if (selectedSkills.includes(skillName)) {
      removeSkill(skillName);
    } else {
      addSkill(skillName);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]} testID="about-you-screen">
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <OnboardIcon width={28} height={28} style={styles.icon} />
          <Text style={styles.step}>2/3</Text>
          <Text style={styles.title}>Tell us a bit more...</Text>
          <Text style={styles.subtitle}>
            Add any of these to see careers that fit you best, or skip to browse everything.
          </Text>

          <Text style={styles.label}>Profession</Text>
          <SelectField
            testID="profession-select"
            placeholder="Current profession"
            value={profession}
            options={[...PROFESSION_OPTIONS]}
            onChange={setProfession}
          />

          <Text style={styles.label}>Education <Text style={styles.optional}>(Optional)</Text></Text>
          <SelectField
            testID="education-level-select"
            placeholder="Highest qualification"
            value={highestQualification}
            options={onboardingOptions?.educationLevels ?? []}
            onChange={setHighestQualification}
          />
          <TextInput
            accessibilityLabel="Field of study"
            onChangeText={setFieldOfStudy}
            placeholder="Field of study"
            style={styles.textInput}
            value={fieldOfStudy ?? ""}
          />

          <View style={styles.labelRow}>
            <Text style={styles.label}>Experience</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Import CV"
              onPress={() => Alert.alert("Import CV", "CV import is not available yet.")}
              hitSlop={8}
            >
              <Text style={styles.importCv}>Import CV</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <View style={styles.half}>
              <SelectField
                testID="years-select"
                placeholder="Years of work"
                value={yearsOfWork}
                options={onboardingOptions?.experienceOptions ?? [...YEARS_OF_WORK_OPTIONS]}
                onChange={setYearsOfWork}
              />
            </View>
            <View style={styles.half}>
              <SelectField
                testID="internships-select"
                placeholder="Internships"
                value={internships}
                options={onboardingOptions?.internshipOptions ?? [...INTERNSHIP_OPTIONS]}
                onChange={setInternships}
              />
            </View>
          </View>

          <Text style={styles.label}>Skills</Text>
          <TagInput
            testID="skills-input"
            placeholder="Add a skill"
            tags={selectedSkills}
            onAdd={addSkill}
            onRemove={removeSkill}
          />

          <Text style={styles.label}>Career interests <Text style={styles.optional}>(Optional)</Text></Text>
          <TagInput
            testID="interests-input"
            placeholder="Add interests"
            tags={interests}
            onAdd={addInterest}
            onRemove={removeInterest}
          />

          <View style={styles.sectionDivider} />
          <OnboardIcon width={28} height={28} style={styles.icon} />
          <Text style={styles.step}>3/3</Text>
          <Text style={styles.title}>Tell us a bit more...</Text>
          <Text style={styles.subtitle}>
            Add any of these to see careers that fit you best, or skip to browse everything.
          </Text>

          <Text style={styles.label}>Skills Required</Text>
          <SkillSelector
            skills={availableSkills}
            selectedSkills={selectedSkills}
            loading={skillsLoading}
            error={skillsError}
            onToggle={toggleSkill}
            onRetry={() => {
              setSkillsLoading(true);
              setSkillsError(null);
              setLoadAttempt((attempt) => attempt + 1);
            }}
          />
          <Text style={styles.hint}>Pick skills you currently have</Text>

          <Text style={styles.label}>Goals <Text style={styles.optional}>(Optional)</Text></Text>
          <SelectField
            testID="goal-select"
            placeholder="Select possible goals for career interests"
            value={goal}
            options={[...GOAL_OPTIONS]}
            onChange={setGoal}
          />

          <Text style={styles.label}>Roadmap <Text style={styles.optional}>(Optional)</Text></Text>
          <SelectField
            testID="roadmap-select"
            placeholder="Select time commitment to your pathway"
            value={roadmapTime}
            options={[...ROADMAP_OPTIONS]}
            onChange={setRoadmapTime}
          />
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip for now"
            disabled={saving}
            onPress={() => void skip()}
            testID="skip-button"
            style={styles.skipButton}
          >
            <Text style={styles.skipText}>Skip for now</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show careers"
            accessibilityState={{ disabled: saving, busy: saving }}
            disabled={saving}
            onPress={() => void showCareers()}
            testID="show-careers-button"
            style={styles.showButton}
          >
            <Text style={styles.showText}>{saving ? "Saving…" : "Show careers"}</Text>
          </Pressable>
        </View>
        {saveError ? (
          <Text accessibilityRole="alert" style={styles.saveError}>
            We couldn&apos;t save your profile. {saveError}
          </Text>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxxl,
    paddingBottom: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: 28,
  },
  icon: { marginBottom: spacing.md },
  step: { ...typography.caption, color: colors.primary, marginBottom: spacing.xs },
  title: { ...typography.sectionTitle, color: colors.text, marginBottom: spacing.sm },
  subtitle: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.xl },
  label: { ...typography.caption, color: colors.text, fontWeight: "600", marginBottom: spacing.sm },
  textInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    color: colors.text,
    ...typography.body,
    marginBottom: spacing.md,
  },
  optional: { color: colors.textTertiary, fontWeight: "400" },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  importCv: { ...typography.caption, color: colors.primary, marginBottom: spacing.sm },
  row: { flexDirection: "row", gap: spacing.sm },
  half: { flex: 1 },
  sectionDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xl },
  hint: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.sm, marginBottom: spacing.md },
  footer: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
  },
  skipButton: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  skipText: { ...typography.bodyMedium, color: colors.textSecondary },
  showButton: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
  },
  showText: { ...typography.bodyMedium, color: colors.surface },
  saveError: {
    ...typography.caption,
    color: colors.danger,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
  },
});
