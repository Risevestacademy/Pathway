import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as ImagePicker from "expo-image-picker";
import Avatar from "@app/assets/icons/cutie.svg";
import type { RootStackParamList } from "@app/navigation/types";
import { authApi } from "@features/auth/api/authApi";
import { useAuth } from "@features/auth/context/AuthContext";
import { useOnboardingStore } from "@features/onboarding/store/onboardingStore";
import { SelectField } from "@shared/components/SelectField";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { skillsAssessmentApi } from "@features/dashboard/api/skillsAssessmentApi";
import {
  profileApi,
  type OnboardingOptionsDto,
  type ProfileFieldDto,
  type ProfileUpdate,
} from "../api/profileApi";

type Props = NativeStackScreenProps<RootStackParamList, "ProfileEdit">;

const TITLES = {
  name: "Name and photo",
  education: "Education",
  experience: "Experience",
  skills: "Skills",
  interests: "Career interests",
} as const;

export function ProfileEditScreen({ navigation, route }: Props) {
  const { state, updateUser } = useAuth();
  const user = state.status === "authenticated" ? state.user : null;
  const onboarding = useOnboardingStore();
  const { section } = route.params;
  const [options, setOptions] = useState<OnboardingOptionsDto | null>(null);
  const [fields, setFields] = useState<ProfileFieldDto[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(
    section !== "name",
  );
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [institution, setInstitution] = useState(user?.institution ?? "");
  const [courseOfStudy, setCourseOfStudy] = useState(
    user?.courseOfStudy ?? onboarding.fieldOfStudy ?? "",
  );
  const [yearFinished, setYearFinished] = useState(
    user?.yearFinished ? String(user.yearFinished) : "",
  );
  const [educationLevel, setEducationLevel] = useState(
    user?.educationLevel ?? onboarding.highestQualification,
  );
  const [experienceYears, setExperienceYears] = useState(user?.experienceYears ?? "");
  const [internshipCount, setInternshipCount] = useState(user?.internshipCount ?? "");
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>(
    user?.skills?.map((skill) => skill.id) ?? [],
  );
  const [selectedFieldSlugs, setSelectedFieldSlugs] = useState<string[]>(
    user?.careerInterests?.map((field) => field.slug) ?? [],
  );
  const [avatarAsset, setAvatarAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [uploadedAvatarUrl, setUploadedAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (section === "name") return;
    const loadOptions = async () => {
      try {
        if (section === "interests") {
          const availableFields = await profileApi.getFields();
          if (!active) return;
          setFields(availableFields);
          if (!user?.careerInterests?.length) {
            const existing = new Set(onboarding.interests.map((interest) => interest.toLowerCase()));
            setSelectedFieldSlugs(
              availableFields
                .filter(
                  (field) =>
                    existing.has(field.slug.toLowerCase()) ||
                    existing.has(field.name.toLowerCase()),
                )
                .map((field) => field.slug),
            );
          }
        } else {
          const availableOptions = await profileApi.getOnboardingOptions();
          if (!active) return;
          setOptions(availableOptions);
          if (section === "skills" && !user?.skills?.length) {
            const existing = new Set(onboarding.skills.map((skill) => skill.toLowerCase()));
            setSelectedSkillIds(
              availableOptions.skills
                .filter((skill) => existing.has(skill.name.toLowerCase()))
                .map((skill) => skill.id),
            );
          }
        }
      } catch (error) {
        if (active) {
          setOptionsError(error instanceof Error ? error.message : "Please try again.");
        }
      } finally {
        if (active) setLoadingOptions(false);
      }
    };
    void loadOptions();
    return () => {
      active = false;
    };
  }, [
    loadAttempt,
    onboarding.interests,
    onboarding.skills,
    section,
    user?.careerInterests,
    user?.skills,
  ]);

  const selectOptions = useMemo(
    () => options?.educationLevels ?? [],
    [options?.educationLevels],
  );

  const chooseAvatar = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setErrorMessage("Allow photo-library access to choose a profile photo.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled) {
        const asset = result.assets[0];
        if (asset.fileSize !== undefined && asset.fileSize > 5 * 1024 * 1024) {
          setErrorMessage("Choose a photo smaller than 5 MB.");
          return;
        }
        if (asset.mimeType && !["image/jpeg", "image/png"].includes(asset.mimeType)) {
          setErrorMessage("Choose a JPG or PNG photo.");
          return;
        }
        setAvatarAsset(asset);
        setUploadedAvatarUrl(null);
        setErrorMessage(null);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Couldn't open your photo library.");
    }
  };

  const save = async () => {
    if (!user || saving) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      if (section === "skills") {
        await skillsAssessmentApi.replaceMySkills(selectedSkillIds);
        updateUser(await authApi.getCurrentUser());
      } else {
        const update: ProfileUpdate = {};
        if (section === "name") {
          if (!firstName.trim() || !lastName.trim()) {
            setErrorMessage("Enter both your first and last name.");
            return;
          }
          update.firstName = firstName.trim();
          update.lastName = lastName.trim();
          if (avatarAsset) {
            const avatarUrl =
              uploadedAvatarUrl ?? (await profileApi.uploadAvatar(avatarAsset));
            setUploadedAvatarUrl(avatarUrl);
            update.avatarUrl = avatarUrl;
          }
        } else if (section === "education") {
          if (educationLevel) update.educationLevel = educationLevel;
          if (institution.trim()) update.institution = institution.trim();
          if (courseOfStudy.trim()) update.courseOfStudy = courseOfStudy.trim();
          if (/^\d{4}$/.test(yearFinished)) update.yearFinished = Number(yearFinished);
        } else if (section === "experience") {
          if (experienceYears) update.experienceYears = experienceYears;
          if (internshipCount) update.internshipCount = internshipCount;
        } else {
          update.careerInterests = selectedFieldSlugs;
        }
        updateUser(await profileApi.updateProfile(update));
      }
      navigation.goBack();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const toggleSelected = (
    value: string,
    selected: string[],
    setSelected: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    setSelected((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]} testID="profile-edit-screen">
      <View style={styles.screen}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backLabel}>‹  Cancel</Text>
        </Pressable>
        <Text style={styles.title}>{TITLES[section]}</Text>
        <Text style={styles.subtitle}>{getSubtitle(section)}</Text>

        {loadingOptions ? (
          <View style={styles.centered}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : optionsError ? (
          <View style={styles.errorBox}>
            <Text accessibilityRole="alert" style={styles.errorText}>
              We couldn't load these options. {optionsError}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setLoadingOptions(true);
                setOptionsError(null);
                setLoadAttempt((attempt) => attempt + 1);
              }}
            >
              <Text style={styles.link}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.form}
            keyboardShouldPersistTaps="handled"
          >
            {section === "name" ? (
              <>
                <View style={styles.photoRow}>
                  {avatarAsset ? (
                    <Image source={{ uri: avatarAsset.uri }} style={styles.avatar} />
                  ) : user?.avatarUrl ? (
                    <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
                  ) : (
                    <Avatar width={48} height={48} />
                  )}
                  <Pressable accessibilityRole="button" onPress={() => void chooseAvatar()}>
                    <Text style={styles.link}>Upload photo</Text>
                  </Pressable>
                </View>
                <FieldLabel title="First name" />
                <TextInput
                  accessibilityLabel="First name"
                  autoCapitalize="words"
                  onChangeText={setFirstName}
                  style={styles.input}
                  value={firstName}
                />
                <FieldLabel title="Last name" />
                <TextInput
                  accessibilityLabel="Last name"
                  autoCapitalize="words"
                  onChangeText={setLastName}
                  style={styles.input}
                  value={lastName}
                />
                <FieldLabel title="Email" />
                <TextInput
                  accessibilityLabel="Email"
                  editable={false}
                  style={[styles.input, styles.readOnlyInput]}
                  value={user?.email ?? ""}
                />
                <Text style={styles.helper}>
                  Email changes are not available yet. Photos are uploaded securely to Cloudinary.
                </Text>
              </>
            ) : null}

            {section === "education" ? (
              <>
                <FieldLabel title="Level" />
                <SelectField
                  placeholder="Select education level"
                  value={educationLevel}
                  options={selectOptions}
                  onChange={setEducationLevel}
                  testID="education-level"
                />
                <FieldLabel title="Field of study" />
                <TextInput
                  accessibilityLabel="Field of study"
                  onChangeText={setCourseOfStudy}
                  style={styles.input}
                  value={courseOfStudy}
                />
                <FieldLabel title="School (optional)" />
                <TextInput
                  accessibilityLabel="School"
                  onChangeText={setInstitution}
                  style={styles.input}
                  value={institution}
                />
                <FieldLabel title="Year finished" />
                <TextInput
                  accessibilityLabel="Year finished"
                  keyboardType="number-pad"
                  maxLength={4}
                  onChangeText={(value) => setYearFinished(value.replace(/\D/g, ""))}
                  placeholder="e.g. 2026"
                  style={styles.input}
                  value={yearFinished}
                />
              </>
            ) : null}

            {section === "experience" ? (
              <>
                <FieldLabel title="Years of experience" />
                <SelectField
                  placeholder="Select experience"
                  value={experienceYears || null}
                  options={options?.experienceOptions ?? []}
                  onChange={setExperienceYears}
                  testID="experience-years"
                />
                <FieldLabel title="Internships" />
                <SelectField
                  placeholder="Select internship count"
                  value={internshipCount || null}
                  options={options?.internshipOptions ?? []}
                  onChange={setInternshipCount}
                  testID="internship-count"
                />
                <Text style={styles.helper}>
                  Your profile currently stores total experience and internship counts. Detailed
                  role history is not available from the profile API.
                </Text>
              </>
            ) : null}

            {section === "skills" ? (
              <>
                <Text style={styles.helper}>Select the skills you currently have.</Text>
                {(options?.skills ?? []).map((skill) => {
                  const checked = selectedSkillIds.includes(skill.id);
                  return (
                    <Pressable
                      key={skill.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      onPress={() => toggleSelected(skill.id, selectedSkillIds, setSelectedSkillIds)}
                      style={styles.choiceRow}
                    >
                      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                        {checked ? <Text style={styles.checkmark}>✓</Text> : null}
                      </View>
                      <View style={styles.choiceCopy}>
                        <Text style={styles.choiceTitle}>{skill.name}</Text>
                        {skill.description ? (
                          <Text style={styles.choiceDescription}>{skill.description}</Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </>
            ) : null}

            {section === "interests" ? (
              <>
                <Text style={styles.helper}>Pick the careers you are curious about.</Text>
                <View style={styles.tags}>
                  {fields.map((field) => {
                    const selected = selectedFieldSlugs.includes(field.slug);
                    return (
                      <Pressable
                        key={field.id}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: selected }}
                        onPress={() =>
                          toggleSelected(field.slug, selectedFieldSlugs, setSelectedFieldSlugs)
                        }
                        style={[styles.tag, selected && styles.selectedTag]}
                      >
                        <Text style={[styles.tagText, selected && styles.selectedTagText]}>
                          {field.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            {errorMessage ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {errorMessage}
              </Text>
            ) : null}
          </ScrollView>
        )}

        {!loadingOptions && !optionsError ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
            disabled={saving}
            onPress={() => void save()}
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            testID="profile-save-button"
          >
            {saving ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.saveButtonText}>
                {section === "skills" ? "Save skills" : "Save"}
              </Text>
            )}
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function FieldLabel({ title }: { title: string }) {
  return <Text style={styles.fieldLabel}>{title}</Text>;
}

function getSubtitle(section: Props["route"]["params"]["section"]): string {
  if (section === "education") return "Add what you have studied or are studying now.";
  if (section === "experience") return "Work and internship experience.";
  if (section === "skills") return "Skills you believe you have help us suggest a starting point.";
  if (section === "interests") return "Pick the careers you are curious about.";
  return "";
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  screen: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  flex: { flex: 1 },
  backButton: {
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  backLabel: { ...typography.caption, color: colors.textSecondary },
  title: { ...typography.sectionTitle, color: colors.text, marginTop: spacing.md },
  subtitle: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  form: { paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  errorBox: {
    borderRadius: radius.sm,
    backgroundColor: "#FEF2F2",
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  errorText: { ...typography.caption, color: colors.danger },
  photoRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.md },
  avatar: { width: 48, height: 48, borderRadius: radius.pill },
  link: { ...typography.caption, color: colors.primary },
  fieldLabel: { ...typography.caption, color: colors.text, marginTop: spacing.xs },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    ...typography.body,
  },
  readOnlyInput: { backgroundColor: colors.background, color: colors.textSecondary },
  helper: { ...typography.caption, color: colors.textSecondary, marginVertical: spacing.xs },
  choiceRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingVertical: spacing.sm,
  },
  checkbox: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 5,
  },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkmark: { color: colors.surface, fontSize: 13, fontWeight: "700" },
  choiceCopy: { flex: 1 },
  choiceTitle: { ...typography.bodyMedium, color: colors.text },
  choiceDescription: { ...typography.caption, color: colors.textSecondary },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tag: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedTag: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  tagText: { ...typography.caption, color: colors.text },
  selectedTagText: { color: colors.primaryDark },
  saveButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  saveButtonDisabled: { opacity: 0.7 },
  saveButtonText: { ...typography.bodyMedium, color: colors.surface },
});
