import type { NavigatorScreenParams } from "@react-navigation/native";

export type RootStackParamList = {
  CreateAccount: undefined;
  Login: undefined;
  VerifyEmail:
    | { flow: "signup"; email: string }
    | { flow: "password-reset" };
  ForgotPassword: undefined;
  CheckEmail: undefined;
  ResetPassword: undefined;
  ResetSuccess: { warning?: string } | undefined;
  CareerLevel: undefined;
  AboutYou: undefined;
  Home: undefined;
  Account: undefined;
  Profile: undefined;
  ProfileEdit: {
    section: "name" | "education" | "experience" | "skills" | "interests";
  };
  ProfileSettings: undefined;
  Feedback: { initialDescription?: string } | undefined;
  HelpFAQ: undefined;
  TermsPrivacy: undefined;
  Notifications: undefined;
  NotificationSettings: undefined;
  PathwayTab: { tab?: "roadmap" | "skillCheck" } | undefined;
  PathwayDetail: { pathwayId: string; careerTitle?: string };
  StageQuiz: {
    pathwayId: string;
    stageId: string;
    stageTitle: string;
    careerTitle: string;
  };
  ResourceDetail: { pathwayId: string; resourceId: string; stepId: string; stageTitle: string; stepTitle: string; careerTitle?: string };
  PracticeTaskDetail: { pathwayId: string; taskId: string; stageTitle: string; stepTitle: string; stepOrder: number; careerTitle?: string };
  Opportunities: { careerId?: string; excludeId?: string } | undefined;
  OpportunityDetail: { opportunityId: string; isSaved?: boolean };
  Saved: undefined;
  LearningStep: { stepId: string };
  /** showFiltered=true means "Show my careers" (apply onboarding interest tags) */
  Catalogue: { showFiltered?: boolean } | undefined;
  CareerDetail: { careerId: string };
  Pathway: { careerId: string; title: string };
};

export type RootScreenNames = keyof RootStackParamList;
export type { NavigatorScreenParams };
