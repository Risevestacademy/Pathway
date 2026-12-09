import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { useAuth } from "@features/auth/context/AuthContext";
import { useOnboardingStore } from "@features/onboarding/store/onboardingStore";
import { profileApi } from "../../api/profileApi";
import { ProfileEditScreen } from "../ProfileEditScreen";

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock("@features/auth/api/authApi", () => ({ authApi: { getCurrentUser: jest.fn() } }));
jest.mock("@features/auth/context/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("@features/onboarding/store/onboardingStore", () => ({
  useOnboardingStore: jest.fn(),
}));
jest.mock("@features/dashboard/api/skillsAssessmentApi", () => ({
  skillsAssessmentApi: { replaceMySkills: jest.fn() },
}));
jest.mock("../../api/profileApi", () => ({
  profileApi: { uploadAvatar: jest.fn(), updateProfile: jest.fn() },
}));
jest.mock("@app/assets/icons/cutie.svg", () => () => null);

const mockAuth = jest.mocked(useAuth);
const mockOnboarding = jest.mocked(useOnboardingStore);
const mockProfileApi = jest.mocked(profileApi);
const mockImagePicker = jest.mocked(ImagePicker);
const updateUser = jest.fn();
const navigationMock = { goBack: jest.fn() };
const navigation = navigationMock as never;
const route = { params: { section: "name" } } as never;

const photo: ImagePicker.ImagePickerAsset = {
  uri: "file:///avatar.jpg",
  width: 100,
  height: 100,
  fileName: "avatar.jpg",
  mimeType: "image/jpeg",
};

const savedUser = {
  id: "user-1",
  email: "ada@example.com",
  role: "USER",
  firstName: "Ada",
  lastName: "Lovelace",
  fullName: "Ada Lovelace",
  avatarUrl: "https://res.cloudinary.com/pathway/image/upload/avatar.jpg",
  emailVerified: true,
  createdAt: "2026-01-01",
};

describe("ProfileEditScreen avatar upload", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockReturnValue({
      state: { status: "authenticated", user: { ...savedUser, avatarUrl: null } },
      updateUser,
    } as never);
    mockOnboarding.mockReturnValue({
      fieldOfStudy: null,
      highestQualification: null,
      skills: [],
      interests: [],
    } as never);
    mockImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
      granted: true,
    } as never);
    mockImagePicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [photo],
    } as never);
  });

  async function selectPhoto() {
    fireEvent.press(screen.getByRole("button", { name: "Upload photo" }));
    await waitFor(() => expect(mockImagePicker.launchImageLibraryAsync).toHaveBeenCalled());
  }

  it("does not save the profile if the Cloudinary upload fails", async () => {
    mockProfileApi.uploadAvatar.mockRejectedValue(new Error("Cloudinary upload failed"));
    render(<ProfileEditScreen navigation={navigation} route={route} />);

    await selectPhoto();
    fireEvent.press(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Cloudinary upload failed")).toBeTruthy();
    expect(mockProfileApi.updateProfile).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
    expect(navigationMock.goBack).not.toHaveBeenCalled();
  });

  it("retries profile saving with the uploaded URL without uploading the photo again", async () => {
    mockProfileApi.uploadAvatar.mockResolvedValue(savedUser.avatarUrl);
    mockProfileApi.updateProfile
      .mockRejectedValueOnce(new Error("Profile save failed"))
      .mockResolvedValueOnce(savedUser);
    render(<ProfileEditScreen navigation={navigation} route={route} />);

    await selectPhoto();
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Profile save failed")).toBeTruthy();
    expect(mockProfileApi.uploadAvatar).toHaveBeenCalledTimes(1);
    expect(mockProfileApi.updateProfile).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ avatarUrl: savedUser.avatarUrl }),
    );

    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(savedUser));

    expect(mockProfileApi.uploadAvatar).toHaveBeenCalledTimes(1);
    expect(mockProfileApi.updateProfile).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ avatarUrl: savedUser.avatarUrl }),
    );
    expect(navigationMock.goBack).toHaveBeenCalledTimes(1);
  });
});
