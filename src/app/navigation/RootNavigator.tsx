import React, { useEffect, useState } from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { CareerLevelScreen } from "@features/onboarding/screens/CareerLevelScreen";
import { AboutYouScreen } from "@features/onboarding/screens/AboutYouScreen";
import { CatalogueScreen } from "@features/careers/screens/CatalogueScreen";
import { CareerDetailScreen } from "@features/careers/screens/CareerDetailScreen";
import { PathwayScreen } from "@features/careers/screens/PathwayScreen";
import { DashboardScreen } from "@features/dashboard/screens/DashboardScreen";
import {
  NotificationSettingsScreen,
  NotificationsScreen,
} from "@features/dashboard/screens/NotificationScreens";
import { LearningStepScreen } from "@features/dashboard/screens/LearningStepScreen";
import { PathwayDetailShellScreen } from "@features/dashboard/screens/PathwayDetailShellScreen";
import { ResourceDetailScreen } from "@features/dashboard/screens/ResourceDetailScreen";
import { PracticeTaskBriefScreen } from "@features/dashboard/screens/PracticeTaskBriefScreen";
import { StageQuizScreen } from "@features/dashboard/screens/StageQuizScreen";
import {
  OpportunitiesTabScreen,
  PathwayTabScreen,
  SavedPathwaysScreen,
} from "@features/dashboard/screens/DashboardSecondaryScreens";
import { OpportunityDetailScreen } from "@features/dashboard/screens/OpportunitiesScreen";
import { CreateAccountScreen } from "@features/auth/screens/CreateAccountScreen";
import { LoginScreen } from "@features/auth/screens/LoginScreen";
import { VerifyEmailScreen } from "@features/auth/screens/VerifyEmailScreen";
import { ForgotPasswordScreen } from "@features/auth/screens/ForgotPasswordScreen";
import { CheckEmailScreen } from "@features/auth/screens/CheckEmailScreen";
import { ResetPasswordScreen } from "@features/auth/screens/ResetPasswordScreen";
import { ResetSuccessScreen } from "@features/auth/screens/ResetSuccessScreen";
import { useAuth } from "@features/auth/context/AuthContext";
import { AccountScreen } from "@features/profile/screens/AccountScreen";
import { ProfileScreen } from "@features/profile/screens/ProfileScreen";
import { ProfileEditScreen } from "@features/profile/screens/ProfileEditScreen";
import { ProfileSettingsScreen } from "@features/profile/screens/ProfileSettingsScreen";
import { FeedbackScreen } from "@features/support/screens/FeedbackScreen";
import { HelpFAQScreen } from "@features/support/screens/HelpFAQScreen";
import { TermsPrivacyScreen } from "@features/support/screens/TermsPrivacyScreen";
import type { RootStackParamList } from "./types";
import { SplashScreen } from "@app/screens/SplashScreen";
import {
  hasCompletedOnboardingInProfile,
  readOnboardingCompletion,
  subscribeToOnboardingCompletion,
} from "@features/onboarding/services/onboardingCompletion";

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { state, passwordResetCompleted, passwordResetWarning } = useAuth();
  const isAuthenticated = state.status === "authenticated";
  const authenticatedUser = isAuthenticated ? state.user : null;
  const [onboardingRoute, setOnboardingRoute] = useState<{
    userId: string | null;
    complete: boolean | null;
  }>({ userId: null, complete: null });

  useEffect(() => {
    if (!authenticatedUser || hasCompletedOnboardingInProfile(authenticatedUser)) {
      return undefined;
    }
    let active = true;
    const user = authenticatedUser;
    const refreshCompletion = () => {
      void readOnboardingCompletion(user.id)
        .then((complete) => {
          if (active) setOnboardingRoute({ userId: user.id, complete });
        })
        .catch((error: unknown) => {
          console.warn("Could not read the saved onboarding completion state.", error);
          if (active) setOnboardingRoute({ userId: user.id, complete: false });
        });
    };
    const unsubscribe = subscribeToOnboardingCompletion(user.id, refreshCompletion);
    refreshCompletion();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [authenticatedUser]);

  const profileShowsCompletion =
    authenticatedUser !== null && hasCompletedOnboardingInProfile(authenticatedUser);
  const storedCompletion =
    authenticatedUser && onboardingRoute.userId === authenticatedUser.id
      ? onboardingRoute.complete
      : null;
  const onboardingResolved =
    !authenticatedUser ||
    profileShowsCompletion ||
    storedCompletion !== null;

  useEffect(() => {
    if (__DEV__) {
      console.info("[auth-trace] navigator:auth-state", {
        status: state.status,
        isAuthenticated,
        onboardingResolved,
      });
    }
  }, [isAuthenticated, onboardingResolved, state.status]);

  if (isAuthenticated && !onboardingResolved) return <SplashScreen />;

  const onboardingComplete =
    authenticatedUser !== null && (profileShowsCompletion || storedCompletion === true);

  return (
    <Stack.Navigator
      key={
        authenticatedUser
          ? `authenticated:${authenticatedUser.id}`
          : `unauthenticated:${passwordResetCompleted ? "reset" : "default"}`
      }
      initialRouteName={
        authenticatedUser
          ? onboardingComplete
            ? "Home"
            : "CareerLevel"
          : state.status === "unauthenticated" && state.error
            ? "Login"
            : passwordResetCompleted
              ? "ResetSuccess"
              : "CreateAccount"
      }
      screenOptions={{ headerShown: false, animation: "slide_from_right" }}
    >
      {authenticatedUser ? (
        <>
          {!onboardingComplete ? (
            <>
              <Stack.Screen name="CareerLevel" component={CareerLevelScreen} />
              <Stack.Screen name="AboutYou" component={AboutYouScreen} />
            </>
          ) : null}
          <Stack.Screen name="Home" component={DashboardScreen} />
          <Stack.Screen name="Account" component={AccountScreen} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
          <Stack.Screen name="ProfileEdit" component={ProfileEditScreen} />
          <Stack.Screen name="ProfileSettings" component={ProfileSettingsScreen} />
          <Stack.Screen name="Feedback" component={FeedbackScreen} />
          <Stack.Screen name="HelpFAQ" component={HelpFAQScreen} />
          <Stack.Screen name="TermsPrivacy" component={TermsPrivacyScreen} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} />
          <Stack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
          <Stack.Screen name="Catalogue" component={CatalogueScreen} />
          <Stack.Screen name="PathwayTab" component={PathwayTabScreen} />
          <Stack.Screen name="PathwayDetail" component={PathwayDetailShellScreen} />
          <Stack.Screen name="ResourceDetail" component={ResourceDetailScreen} />
          <Stack.Screen name="PracticeTaskDetail" component={PracticeTaskBriefScreen} />
          <Stack.Screen name="StageQuiz" component={StageQuizScreen} />
          <Stack.Screen name="Opportunities" component={OpportunitiesTabScreen} />
          <Stack.Screen name="OpportunityDetail" component={OpportunityDetailScreen} />
          <Stack.Screen name="Saved" component={SavedPathwaysScreen} />
          <Stack.Screen name="LearningStep" component={LearningStepScreen} />
          <Stack.Screen name="CareerDetail" component={CareerDetailScreen} />
          <Stack.Screen name="Pathway" component={PathwayScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="CreateAccount" component={CreateAccountScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          <Stack.Screen name="CheckEmail" component={CheckEmailScreen} />
          <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
          <Stack.Screen
            name="ResetSuccess"
            component={ResetSuccessScreen}
            initialParams={passwordResetWarning ? { warning: passwordResetWarning } : undefined}
          />
        </>
      )}
    </Stack.Navigator>
  );
}
