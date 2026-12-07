import { ApiRequestError, apiRequest } from "@shared/api/client";

export const feedbackCategories = [
  { value: "INCORRECT_CONTENT", label: "Incorrect content" },
  { value: "BROKEN_LINK", label: "Broken link" },
  { value: "USABILITY", label: "Usability" },
  { value: "OTHER", label: "Other" },
] as const;

export type FeedbackCategory = (typeof feedbackCategories)[number]["value"];

export interface SubmitFeedbackRequest {
  category: FeedbackCategory;
  description: string;
}

export interface SubmitFeedbackResponse {
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export class FeedbackApi {
  async submit(request: SubmitFeedbackRequest): Promise<SubmitFeedbackResponse> {
    const response = await apiRequest<unknown>("/api/v1/feedback", {
      method: "POST",
      requiresAuth: true,
      body: {
        ...request,
        section: "GENERAL",
        targetType: "OTHER",
      },
    });

    if (!isRecord(response) || typeof response.message !== "string") {
      throw new ApiRequestError(0, "Invalid feedback response", "invalid-response");
    }

    return { message: response.message };
  }
}

export const feedbackApi = new FeedbackApi();
