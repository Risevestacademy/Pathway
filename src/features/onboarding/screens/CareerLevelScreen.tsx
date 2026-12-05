import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ScreenContainer } from "@shared/components/ScreenContainer";
import { PrimaryButton } from "@shared/components/PrimaryButton";
import { colors, spacing, typography } from "@shared/design-system/tokens";
import { usePathwayAnalytics } from "@shared/analytics/usePathwayAnalytics";
import OnboardIcon from "@app/assets/icons/onboard.svg";
import type { CareerLevel } from "@shared/types/domain";
import type { RootStackParamList } from "@app/navigation/types";
import { useOnboardingStore } from "../store/onboardingStore";
import { canContinueFromStep1 } from "../validation";
import { CareerLevelCard } from "../components/CareerLevelCard";
import { useAuth } from "@features/auth/context/AuthContext";
import { profileApi } from "@features/profile/api/profileApi";

type Props = NativeStackScreenProps<RootStackParamList, "CareerLevel">;

const LEVEL_OPTIONS: {
  level: CareerLevel;
  title: string;
  description: string;
  icon: "school-outline" | "ribbon-outline" | "briefcase-outline";
}[] = [
  {
    level: "STUDENT",
    title: "University student",
    description: "Currently studying and exploring options",
    icon: "school-outline",
  },
  {
    level: "RECENT_GRAD",
    title: "Recent graduate",
    description: "Currently studying and exploring options",
    icon: "ribbon-outline",
  },
  {
    level: "EARLY_CAREER",
    title: "Early-career professional",
    description: "Currently studying and exploring options",
    icon: "briefcase-outline",
  },
];

export function CareerLevelScreen({ navigation }: Props) {
  const analytics = usePathwayAnalytics();
  const { updateUser } = useAuth();
  const level = useOnboardingStore((s) => s.level);
  const selectLevel = useOnboardingStore((s) => s.selectLevel);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const canContinue = canContinueFromStep1(level);

  const handleLevelSelect = (selectedLevel: CareerLevel) => {
    selectLevel(selectedLevel);
    analytics.capture("career_level_selected", { career_level: selectedLevel });
  };

  const continueOnboarding = async () => {
    if (!level || saving) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      updateUser(await profileApi.updateProfile({ careerStage: level }));
      navigation.navigate("AboutYou");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer testID="career-level-screen" contentStyle={styles.content}>
      <OnboardIcon width={28} height={28} style={styles.icon} />
      <Text style={styles.step}>1/3</Text>
      <Text style={styles.title}>Where are you in your career?</Text>
      <Text style={styles.subtitle}>
        {"We'll put the most relevant careers first. You can change this any time."}
      </Text>

      <View style={styles.options}>
        {LEVEL_OPTIONS.map((option) => (
          <CareerLevelCard
            key={option.level}
            testID={`level-${option.level}`}
            level={option.level}
            title={option.title}
            description={option.description}
            icon={option.icon}
            selected={level === option.level}
            onSelect={handleLevelSelect}
          />
        ))}
      </View>

      <View style={styles.footer}>
        <PrimaryButton
          title="Next"
          testID="continue-button"
          disabled={!canContinue || saving}
          loading={saving}
          onPress={() => void continueOnboarding()}
        />
        {errorMessage ? (
          <Text accessibilityRole="alert" style={styles.error}>
            We couldn't save your career level. {errorMessage}
          </Text>
        ) : null}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, backgroundColor: colors.surface, borderRadius: 28, paddingTop: spacing.xxxl },
  icon: { marginBottom: spacing.md },
  step: { ...typography.caption, color: colors.primary, marginBottom: spacing.xs },
  title: { ...typography.sectionTitle, color: colors.text, marginBottom: spacing.sm },
  subtitle: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.xxl },
  options: { marginBottom: spacing.xl },
  footer: { marginTop: "auto", paddingTop: spacing.xl },
  error: { ...typography.caption, color: colors.danger, marginTop: spacing.sm },
});
