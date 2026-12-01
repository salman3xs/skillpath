import { createApiClient } from "@skillpath/api-contract";
import Constants from "expo-constants";
import { resolveApiUrl } from "./api-url";

export const api = createApiClient(
  resolveApiUrl({
    configured: process.env.EXPO_PUBLIC_API_URL,
    devHost: Constants.expoConfig?.hostUri,
    isDev: __DEV__,
  }),
);
