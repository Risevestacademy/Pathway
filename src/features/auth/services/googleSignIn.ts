import { Platform } from "react-native";
import {
  GoogleSignin,
  type SignInResponse,
} from "@react-native-google-signin/google-signin";
import { config } from "@app/config/env";

export type GoogleSignInErrorKind =
  | "unsupported-platform"
  | "missing-client-id"
  | "play-services"
  | "missing-id-token"
  | "configuration"
  | "sign-in-failed";

export class GoogleSignInError extends Error {
  constructor(
    public readonly kind: GoogleSignInErrorKind,
    message: string,
    public readonly nativeCode: string | null = null,
  ) {
    super(message);
    this.name = "GoogleSignInError";
  }
}

export class GoogleSignInService {
  private configured = false;
  private pendingSignIn: Promise<string | null> | null = null;

  async getIdToken(): Promise<string | null> {
    if (this.pendingSignIn) return this.pendingSignIn;

    const pending = this.performSignIn();
    this.pendingSignIn = pending;
    void pending.finally(() => {
      if (this.pendingSignIn === pending) this.pendingSignIn = null;
    }).catch(() => undefined);
    return pending;
  }

  private async performSignIn(): Promise<string | null> {
    if (Platform.OS !== "android") {
      throw new GoogleSignInError(
        "unsupported-platform",
        "Google sign-in is currently configured for Android only.",
      );
    }

    const webClientId = config.googleWebClientId.trim();
    if (!webClientId.endsWith(".apps.googleusercontent.com")) {
      throw new GoogleSignInError(
        "missing-client-id",
        "Google sign-in is not configured for this build.",
      );
    }

    if (!this.configured) {
      GoogleSignin.configure({ webClientId });
      this.configured = true;
    }

    try {
      const hasPlayServices = await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });
      if (!hasPlayServices) {
        throw new GoogleSignInError(
          "play-services",
          "Google Play Services is unavailable or needs an update.",
        );
      }
    } catch {
      throw new GoogleSignInError(
        "play-services",
        "Google Play Services is unavailable or needs an update.",
      );
    }

    let response: SignInResponse;
    try {
      try {
        await GoogleSignin.signOut();
      } catch {
        // Clearing a prior native Google session is best-effort; still show sign-in.
      }

      response = await GoogleSignin.signIn();
    } catch (error) {
      const nativeCode =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (typeof error.code === "string" || typeof error.code === "number")
          ? String(error.code)
          : null;
      if (nativeCode === "SIGN_IN_CANCELLED") return null;
      if (nativeCode === "10" || nativeCode === "DEVELOPER_ERROR") {
        throw new GoogleSignInError(
          "configuration",
          "Google sign-in is misconfigured for this Android app.",
          nativeCode,
        );
      }
      throw new GoogleSignInError(
        "sign-in-failed",
        "Google sign-in could not be completed.",
        nativeCode,
      );
    }
    if (response.type === "cancelled") return null;

    if (__DEV__) {
      console.info("[auth-trace] google:account-selected", {
        email: response.data.user.email,
      });
    }

    const idToken = response.data.idToken;
    if (!idToken) {
      throw new GoogleSignInError(
        "missing-id-token",
        "Google did not return a sign-in token. Please try again.",
      );
    }
    return idToken;
  }
}

export const googleSignInService = new GoogleSignInService();
