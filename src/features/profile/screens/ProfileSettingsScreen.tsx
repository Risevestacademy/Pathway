import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@app/navigation/types";
import { useAuth } from "@features/auth/context/AuthContext";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";
import { profileApi } from "../api/profileApi";

type Props = NativeStackScreenProps<RootStackParamList, "ProfileSettings">;
type SettingsTab = "account" | "notifications" | "privacy";

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "account", label: "Account" },
  { id: "notifications", label: "Notifications" },
  { id: "privacy", label: "Privacy" },
];

export function ProfileSettingsScreen({ navigation }: Props) {
  const { state, updateUser, setPasswordResetEmail, logout } = useAuth();
  const user = state.status === "authenticated" ? state.user : null;
  const [tab, setTab] = useState<SettingsTab>("account");
  const [analyticsEnabled, setAnalyticsEnabled] = useState(user?.analyticsEnabled ?? false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const updateAnalytics = async (value: boolean) => {
    if (savingPrivacy) return;
    setSavingPrivacy(true);
    setErrorMessage(null);
    try {
      const updated = await profileApi.updateProfile({ analyticsEnabled: value });
      updateUser(updated);
      setAnalyticsEnabled(value);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } catch {
      Alert.alert(
        "Sign-out incomplete",
        "We couldn't complete server sign-out or local credential cleanup. Please try again.",
      );
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]} testID="profile-settings-screen">
      <View style={styles.container}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backLabel}>‹  Back</Text>
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>Manage your account and your data.</Text>
        <View style={styles.tabs}>
          {TABS.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === item.id }}
              onPress={() => {
                setTab(item.id);
                setErrorMessage(null);
              }}
              style={[styles.tab, tab === item.id && styles.selectedTab]}
            >
              <Text style={[styles.tabText, tab === item.id && styles.selectedTabText]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {errorMessage ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            {errorMessage}
          </Text>
        ) : null}

        {tab === "account" ? (
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.intro}>Sign-in details</Text>
            <View style={styles.card}>
              <SettingRow label="Email" value={user?.email ?? ""} />
              <SettingRow
                label="Password"
                value="Reset your password"
                action="Change"
                onPress={() => {
                  if (user?.email) setPasswordResetEmail(user.email);
                  navigation.navigate("ForgotPassword");
                }}
              />
            </View>
            <Text style={styles.helper}>
              Email changes are not available yet. Use password reset to update your password.
            </Text>
            <Text style={styles.intro}>This device</Text>
            <View style={styles.card}>
              <SettingRow
                label="Sign out"
                value="Sign out of Pathway on this phone."
                action={signingOut ? "Signing out…" : "Sign out"}
                onPress={() =>
                  Alert.alert("Sign out", "Sign out of Pathway on this device?", [
                    { text: "Cancel", style: "cancel" },
                    { text: "Sign out", style: "destructive", onPress: () => void handleSignOut() },
                  ])
                }
              />
            </View>
          </ScrollView>
        ) : null}

        {tab === "notifications" ? (
          <View style={styles.body}>
            <Text style={styles.intro}>
              Choose what we tell you about, and where push alerts come later.
            </Text>
            <View style={styles.card}>
              <Text style={styles.rowTitle}>Notification preferences</Text>
              <Text style={styles.rowValue}>
                Manage in-app and email updates for openings, roadmap changes, and reminders.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => navigation.navigate("NotificationSettings")}
                style={styles.manageButton}
              >
                <Text style={styles.manageButtonText}>Manage notifications</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {tab === "privacy" ? (
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.intro}>Your data</Text>
            <View style={styles.card}>
              <Text style={styles.rowTitle}>Usage analytics</Text>
              <Text style={styles.rowValue}>
                Share optional product analytics to help us improve Pathway. Error diagnostics
                may still be processed.
              </Text>
              <View style={styles.switchRow}>
                <Text style={styles.rowLabel}>Allow product analytics</Text>
                {savingPrivacy ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Switch
                    accessibilityLabel="Usage analytics"
                    disabled={savingPrivacy}
                    onValueChange={(value) => void updateAnalytics(value)}
                    value={analyticsEnabled}
                    trackColor={{ false: "#D1D5DB", true: colors.primary }}
                  />
                )}
              </View>
            </View>
            <View style={styles.card}>
              <Text style={styles.rowTitle}>Download my data</Text>
              <Text style={styles.rowValue}>
                Data export is not available yet.
              </Text>
            </View>
            <View style={[styles.card, styles.dangerCard]}>
              <Text style={styles.rowTitle}>Delete account</Text>
              <Text style={styles.rowValue}>
                Account deletion is not available yet. Your profile and progress remain unchanged.
              </Text>
            </View>
          </ScrollView>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function SettingRow({
  label,
  value,
  action,
  onPress,
}: {
  label: string;
  value: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
      {action && onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={styles.changeButton}>
          <Text style={styles.changeButtonText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  container: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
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
  tabs: {
    flexDirection: "row",
    borderRadius: radius.md,
    backgroundColor: "#F3F4F6",
    padding: spacing.xs,
    marginTop: spacing.lg,
  },
  tab: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  selectedTab: { backgroundColor: colors.surface },
  tabText: { ...typography.caption, color: colors.textSecondary },
  selectedTabText: { color: colors.text, fontWeight: "600" },
  body: { paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  intro: { ...typography.caption, color: colors.textSecondary },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  dangerCard: { borderColor: "#FCA5A5" },
  settingRow: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingVertical: spacing.sm,
  },
  rowCopy: { flex: 1 },
  rowTitle: { ...typography.bodyMedium, color: colors.text },
  rowValue: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  rowLabel: { ...typography.caption, color: colors.text },
  changeButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  changeButtonText: { ...typography.caption, color: colors.text },
  helper: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.md },
  switchRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
  },
  manageButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  manageButtonText: { ...typography.caption, color: colors.primary },
  errorText: { ...typography.caption, color: colors.danger, marginTop: spacing.md },
});
