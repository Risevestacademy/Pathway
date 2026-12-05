import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { usePostHog } from "posthog-react-native";
import { useAuth } from "@features/auth/context/AuthContext";
import { usePathwayAnalytics } from "../usePathwayAnalytics";

jest.mock("@features/auth/context/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("posthog-react-native", () => ({
  usePostHog: jest.fn(),
}));

const mockCapture = jest.fn();
const mockLoggerError = jest.fn();
const mockLoggerInfo = jest.fn();

function AnalyticsTrigger() {
  const analytics = usePathwayAnalytics();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => analytics.capture("test_event", { source: "unit-test" })}
    >
      <Text>Capture event</Text>
    </Pressable>
  );
}

describe("usePathwayAnalytics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(usePostHog).mockReturnValue({
      capture: mockCapture,
      logger: { error: mockLoggerError, info: mockLoggerInfo },
    } as unknown as ReturnType<typeof usePostHog>);
  });

  it("does not capture product events when analytics are disabled", () => {
    jest.mocked(useAuth).mockReturnValue({
      state: { status: "authenticated", user: { analyticsEnabled: false } },
    } as ReturnType<typeof useAuth>);
    const { getByRole } = render(<AnalyticsTrigger />);

    fireEvent.press(getByRole("button", { name: "Capture event" }));
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it("captures product events when the signed-in user has enabled analytics", () => {
    jest.mocked(useAuth).mockReturnValue({
      state: { status: "authenticated", user: { analyticsEnabled: true } },
    } as ReturnType<typeof useAuth>);
    const { getByRole } = render(<AnalyticsTrigger />);

    fireEvent.press(getByRole("button", { name: "Capture event" }));
    expect(mockCapture).toHaveBeenCalledWith("test_event", { source: "unit-test" });
  });
});
