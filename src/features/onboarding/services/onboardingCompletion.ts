import * as SecureStore from "expo-secure-store";
import type { AuthUser } from "@features/auth/types/auth.types";

const listenersByUserId = new Map<string, Set<() => void>>();

function storageKey(userId: string): string {
  const encodedUserId = Array.from(userId, (character) =>
    character.codePointAt(0)!.toString(16),
  ).join("-");
  return `pathway.onboarding-complete.v1.${encodedUserId}`;
}

/**
 * The current profile contract has no onboarding-completion field. Use its
 * persisted profile data when available, then a per-account secure marker for
 * the valid case where the user intentionally skips every optional question.
 */
export function hasCompletedOnboardingInProfile(user: AuthUser): boolean {
  const hasFollowupProfileData = Boolean(
    user.educationLevel ||
      user.institution ||
      user.yearFinished ||
      user.courseOfStudy ||
      user.internshipCount ||
      user.experienceYears ||
      user.weeklyTimeCommitment ||
      user.learningGoals?.length ||
      user.skills?.length ||
      user.careerInterests?.length,
  );
  return Boolean(user.careerStage && hasFollowupProfileData);
}

export async function readOnboardingCompletion(userId: string): Promise<boolean> {
  return (await SecureStore.getItemAsync(storageKey(userId))) === "complete";
}

export async function markOnboardingComplete(userId: string): Promise<void> {
  await SecureStore.setItemAsync(storageKey(userId), "complete");
  listenersByUserId.get(userId)?.forEach((listener) => listener());
}

export function subscribeToOnboardingCompletion(
  userId: string,
  listener: () => void,
): () => void {
  const listeners = listenersByUserId.get(userId) ?? new Set<() => void>();
  listeners.add(listener);
  listenersByUserId.set(userId, listeners);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) listenersByUserId.delete(userId);
  };
}
