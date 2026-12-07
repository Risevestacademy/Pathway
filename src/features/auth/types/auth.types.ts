export type AuthUser = {
  id: string;
  email: string;
  role: string;
  firstName?: string | null;
  lastName?: string | null;
  fullName: string | null;
  emailVerified: boolean;
  createdAt: string;
  avatarUrl?: string | null;
  careerStage?: string | null;
  educationLevel?: string | null;
  institution?: string | null;
  yearFinished?: number | null;
  courseOfStudy?: string | null;
  internshipCount?: string | null;
  experienceYears?: string | null;
  learningGoals?: string[];
  weeklyTimeCommitment?: string | null;
  analyticsEnabled?: boolean;
  skills?: { id: string; name: string }[];
  careerInterests?: { id: string; name: string; slug: string }[];
};

export type AuthSessionResponse = {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
};

export type RefreshResponse = {
  accessToken: string;
  refreshToken: string;
};

export type RegisterRequest = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
};

export type RegisterResponse = {
  message: string;
  email: string;
};

export type LoginRequest = {
  email: string;
  password: string;
};

export type VerifyEmailRequest = {
  email: string;
  otp: string;
};

export type EmailRequest = {
  email: string;
};

export type MobilePasswordResetConfirmRequest = {
  email: string;
  otp: string;
  newPassword: string;
};

export type RefreshRequest = {
  refreshToken: string;
};

export type LogoutRequest = {
  refreshToken: string;
};

export type GoogleSignInRequest = {
  idToken: string;
};
