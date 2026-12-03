import { createApiClient } from "@skillpath/api-contract";
import Constants from "expo-constants";
import { resolveApiUrl } from "./api-url";

/** The server's address, which is also where shared lessons are read. */
export const apiUrl = resolveApiUrl({
  configured: process.env.EXPO_PUBLIC_API_URL,
  devHost: Constants.expoConfig?.hostUri,
  isDev: __DEV__,
});

export const api = createApiClient(apiUrl);
