import { useCallback } from "react";
import { usePostHog } from "posthog-react-native";
import { useAuth } from "@features/auth/context/AuthContext";

type PostHogClient = ReturnType<typeof usePostHog>;
type CaptureArgs = Parameters<PostHogClient["capture"]>;
type LoggerErrorArgs = Parameters<PostHogClient["logger"]["error"]>;
type LoggerInfoArgs = Parameters<PostHogClient["logger"]["info"]>;

export function usePathwayAnalytics() {
  const posthog = usePostHog();
  const { state } = useAuth();
  const analyticsEnabled =
    state.status === "authenticated" && state.user.analyticsEnabled === true;

  const capture = useCallback(
    (...args: CaptureArgs) => {
      if (analyticsEnabled) posthog.capture(...args);
    },
    [analyticsEnabled, posthog],
  );
  const logError = useCallback(
    (...args: LoggerErrorArgs) => {
      if (analyticsEnabled) posthog.logger.error(...args);
    },
    [analyticsEnabled, posthog],
  );
  const logInfo = useCallback(
    (...args: LoggerInfoArgs) => {
      if (analyticsEnabled) posthog.logger.info(...args);
    },
    [analyticsEnabled, posthog],
  );

  return { capture, logger: { error: logError, info: logInfo } };
}
