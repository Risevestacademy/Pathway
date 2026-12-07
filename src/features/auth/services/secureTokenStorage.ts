import * as SecureStore from "expo-secure-store";

export interface RefreshTokenStorage {
  getRefreshToken(): Promise<string | null>;
  setRefreshToken(token: string): Promise<void>;
  clearRefreshToken(): Promise<void>;
}

export const secureTokenStorage: RefreshTokenStorage = {
  getRefreshToken() {
    return SecureStore.getItemAsync("pathway.refreshToken");
  },
  async setRefreshToken(token) {
    if (__DEV__) console.info("[auth-trace] secure-store:write-start");
    await SecureStore.setItemAsync("pathway.refreshToken", token);
    if (__DEV__) console.info("[auth-trace] secure-store:write-resolved");
  },
  async clearRefreshToken() {
    await SecureStore.deleteItemAsync("pathway.refreshToken");
  },
};
