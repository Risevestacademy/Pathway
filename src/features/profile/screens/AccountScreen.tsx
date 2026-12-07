import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import Avatar from "@app/assets/icons/cutie.svg";
import type { RootStackParamList } from "@app/navigation/types";
import { useAuth } from "@features/auth/context/AuthContext";
import { colors, radius, spacing, typography } from "@shared/design-system/tokens";

type Props = NativeStackScreenProps<RootStackParamList, "Account">;

export function AccountScreen({ navigation }: Props) {
  const { state, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const user = state.status === "authenticated" ? state.user : null;
  const displayName =
    user?.fullName?.trim() ||
    [user?.firstName, user?.lastName]
      .filter((name): name is string => Boolean(name?.trim()))
      .join(" ") ||
    "Your account";

  const signOut = async () => {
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
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]} testID="account-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backLabel}>‹  Back</Text>
        </Pressable>

        <View style={styles.identityCard}>
          <View style={styles.identity}>
            {user?.avatarUrl ? (
              <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
            ) : (
              <Avatar width={48} height={48} />
            )}
            <View style={styles.identityText}>
              <Text numberOfLines={1} style={styles.name}>
                {displayName}
              </Text>
              <Text numberOfLines={1} style={styles.email}>
                {user?.email ?? ""}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate("Profile")}
            style={styles.viewButton}
          >
            <Text style={styles.actionLabel}>View profile</Text>
          </Pressable>
        </View>

        <View style={styles.menu}>
          <MenuRow
            title="Profile"
            subtitle="Education, skills and interests"
            onPress={() => navigation.navigate("Profile")}
          />
          <MenuRow
            title="Settings"
            subtitle="Email, password, notifications and privacy"
            onPress={() => navigation.navigate("ProfileSettings")}
          />
          <MenuRow
            title="Send feedback"
            subtitle="Tell us what is working and what is not"
            onPress={() => navigation.navigate("Feedback")}
          />
        </View>
        <View style={styles.menu}>
          <MenuRow
            title="Help and FAQs"
            onPress={() => navigation.navigate("HelpFAQ")}
          />
          <MenuRow
            title="Terms and privacy"
            onPress={() => navigation.navigate("TermsPrivacy")}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: signingOut, busy: signingOut }}
          disabled={signingOut}
          onPress={() =>
            Alert.alert("Sign out", "Sign out of Pathway on this device?", [
              { text: "Cancel", style: "cancel" },
              { text: "Sign out", style: "destructive", onPress: () => void signOut() },
            ])
          }
          style={styles.signOutButton}
        >
          {signingOut ? (
            <ActivityIndicator color={colors.danger} size="small" />
          ) : (
            <Text style={styles.signOutLabel}>Sign out</Text>
          )}
        </Pressable>
        <Text style={styles.version}>Pathway</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function MenuRow({
  title,
  subtitle,
  onPress,
}: {
  title: string;
  subtitle?: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.menuRow}>
      <View style={styles.menuCopy}>
        <Text style={styles.menuTitle}>{title}</Text>
        {subtitle ? <Text style={styles.menuSubtitle}>{subtitle}</Text> : null}
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, padding: spacing.lg, paddingBottom: spacing.xxxl },
  backButton: {
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.lg,
  },
  backLabel: { ...typography.caption, color: colors.textSecondary },
  identityCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  avatar: { width: 48, height: 48, borderRadius: radius.pill },
  identityText: { flex: 1 },
  name: { ...typography.bodyMedium, color: colors.text },
  email: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  viewButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginTop: spacing.md,
  },
  actionLabel: { ...typography.caption, color: colors.text },
  menu: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: "hidden",
    marginBottom: spacing.md,
  },
  menuRow: {
    minHeight: 66,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  menuCopy: { flex: 1 },
  menuTitle: { ...typography.bodyMedium, color: colors.text },
  menuSubtitle: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  chevron: { color: colors.textSecondary, fontSize: 24, marginLeft: spacing.md },
  signOutButton: {
    minHeight: 48,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    marginTop: spacing.lg,
  },
  signOutLabel: { ...typography.body, color: colors.danger },
  version: {
    ...typography.caption,
    color: colors.textTertiary,
    textAlign: "center",
    marginTop: spacing.xl,
  },
});
