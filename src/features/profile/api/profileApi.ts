import type { ImagePickerAsset } from "expo-image-picker";
import type { AuthUser } from "@features/auth/types/auth.types";
import { ApiRequestError, apiRequest } from "@shared/api/client";

export interface ProfileOptionDto {
  value: string;
  label: string;
}

export interface ProfileSkillDto {
  id: string;
  name: string;
  description: string;
}

export interface ProfileFieldDto {
  id: string;
  name: string;
  slug: string;
}

export interface OnboardingOptionsDto {
  educationLevels: ProfileOptionDto[];
  internshipOptions: ProfileOptionDto[];
  experienceOptions: ProfileOptionDto[];
  skills: ProfileSkillDto[];
  fields: ProfileFieldDto[];
}

export interface ProfileUpdate {
  firstName?: string;
  lastName?: string;
  avatarUrl?: string | null;
  careerStage?: string;
  educationLevel?: string;
  institution?: string;
  yearFinished?: number;
  courseOfStudy?: string;
  internshipCount?: string;
  experienceYears?: string;
  learningGoals?: string[];
  weeklyTimeCommitment?: string;
  careerInterests?: string[];
  analyticsEnabled?: boolean;
}

export interface ProfileDashboardDto {
  activePathway: {
    pathwayId: string;
    career: { id: string; title: string; description: string; retired: boolean };
    progress: {
      completed: number;
      total: number;
      percentage: number;
      nextStepId: string | null;
      selfReported: boolean;
    };
  } | null;
}

interface AvatarUploadSignatureDto {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  uploadPreset: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(message: string): never {
  throw new ApiRequestError(0, message, "invalid-response");
}

function parseOptions(value: unknown): ProfileOptionDto[] {
  if (!Array.isArray(value)) return invalidResponse("Invalid onboarding options response");
  return value.map((option) => {
    if (
      !isRecord(option) ||
      typeof option.value !== "string" ||
      typeof option.label !== "string"
    ) {
      return invalidResponse("Invalid onboarding options response");
    }
    return { value: option.value, label: option.label };
  });
}

function parseFields(value: unknown): ProfileFieldDto[] {
  if (!Array.isArray(value)) return invalidResponse("Invalid fields response");
  return value.map((field) => {
    if (
      !isRecord(field) ||
      typeof field.id !== "string" ||
      typeof field.name !== "string" ||
      typeof field.slug !== "string"
    ) {
      return invalidResponse("Invalid fields response");
    }
    return { id: field.id, name: field.name, slug: field.slug };
  });
}

function parseOnboardingOptions(value: unknown): OnboardingOptionsDto {
  if (!isRecord(value) || !Array.isArray(value.skills)) {
    return invalidResponse("Invalid onboarding options response");
  }
  const skills = value.skills.map((skill) => {
    if (
      !isRecord(skill) ||
      typeof skill.id !== "string" ||
      typeof skill.name !== "string" ||
      typeof skill.description !== "string"
    ) {
      return invalidResponse("Invalid onboarding options response");
    }
    return { id: skill.id, name: skill.name, description: skill.description };
  });
  return {
    educationLevels: parseOptions(value.educationLevels),
    internshipOptions: parseOptions(value.internshipOptions),
    experienceOptions: parseOptions(value.experienceOptions),
    skills,
    fields: parseFields(value.fields),
  };
}

function parseDashboard(value: unknown): ProfileDashboardDto {
  if (!isRecord(value)) return invalidResponse("Invalid dashboard response");
  if (value.activePathway === null || value.activePathway === undefined) {
    return { activePathway: null };
  }
  const active = value.activePathway;
  if (
    !isRecord(active) ||
    typeof active.pathwayId !== "string" ||
    !isRecord(active.career) ||
    typeof active.career.id !== "string" ||
    typeof active.career.title !== "string" ||
    typeof active.career.description !== "string" ||
    typeof active.career.retired !== "boolean" ||
    !isRecord(active.progress) ||
    typeof active.progress.completed !== "number" ||
    typeof active.progress.total !== "number" ||
    typeof active.progress.percentage !== "number" ||
    (active.progress.nextStepId !== null &&
      typeof active.progress.nextStepId !== "string") ||
    typeof active.progress.selfReported !== "boolean"
  ) {
    return invalidResponse("Invalid dashboard response");
  }
  return {
    activePathway: {
      pathwayId: active.pathwayId,
      career: {
        id: active.career.id,
        title: active.career.title,
        description: active.career.description,
        retired: active.career.retired,
      },
      progress: {
        completed: active.progress.completed,
        total: active.progress.total,
        percentage: active.progress.percentage,
        nextStepId: active.progress.nextStepId,
        selfReported: active.progress.selfReported,
      },
    },
  };
}

function parseAvatarSignature(value: unknown): AvatarUploadSignatureDto {
  if (
    !isRecord(value) ||
    typeof value.cloudName !== "string" ||
    typeof value.apiKey !== "string" ||
    typeof value.timestamp !== "number" ||
    typeof value.signature !== "string" ||
    typeof value.folder !== "string" ||
    typeof value.uploadPreset !== "string"
  ) {
    return invalidResponse("Invalid avatar upload signature response");
  }
  return {
    cloudName: value.cloudName,
    apiKey: value.apiKey,
    timestamp: value.timestamp,
    signature: value.signature,
    folder: value.folder,
    uploadPreset: value.uploadPreset,
  };
}

export class ProfileApi {
  async getFields(): Promise<ProfileFieldDto[]> {
    return parseFields(await apiRequest<unknown>("/api/v1/fields"));
  }

  async getOnboardingOptions(): Promise<OnboardingOptionsDto> {
    return parseOnboardingOptions(
      await apiRequest<unknown>("/api/v1/onboarding/options"),
    );
  }

  getDashboard(): Promise<ProfileDashboardDto> {
    return apiRequest<unknown>("/api/v1/me/dashboard", { requiresAuth: true }).then(
      parseDashboard,
    );
  }

  updateProfile(update: ProfileUpdate): Promise<AuthUser> {
    return apiRequest<AuthUser>("/api/v1/users/me", {
      method: "PATCH",
      requiresAuth: true,
      body: update,
    });
  }

  async uploadAvatar(asset: ImagePickerAsset): Promise<string> {
    const signature = parseAvatarSignature(
      await apiRequest<unknown>("/api/v1/media/avatar/signature", {
        method: "POST",
        requiresAuth: true,
      }),
    );
    const fileName = asset.fileName ?? "avatar.jpg";
    const mimeType =
      asset.mimeType ??
      (asset.fileName?.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
    const body = new FormData();
    body.append("file", {
      uri: asset.uri,
      name: fileName,
      type: mimeType,
    } as unknown as Blob);
    body.append("api_key", signature.apiKey);
    body.append("timestamp", String(signature.timestamp));
    body.append("signature", signature.signature);
    body.append("folder", signature.folder);
    body.append("upload_preset", signature.uploadPreset);

    let response: Response;
    try {
      response = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/image/upload`,
        { method: "POST", body },
      );
    } catch {
      throw new ApiRequestError(0, "Avatar upload failed", "network");
    }
    if (!response.ok) {
      throw new ApiRequestError(response.status, "Avatar upload failed");
    }
    const result: unknown = await response.json();
    if (!isRecord(result) || typeof result.secure_url !== "string") {
      return invalidResponse("Invalid avatar upload response");
    }
    return result.secure_url;
  }
}

export const profileApi = new ProfileApi();
