import type { ExpoConfig } from "expo/config";

// Another distribution can build this same app under its own name by setting these variables.
// TODO(spec): choose the real app identifier before the first store release; it cannot change later.
const appId = process.env.MOBILE_APP_ID ?? "com.example.skillpath";

const config: ExpoConfig = {
  name: process.env.MOBILE_APP_NAME ?? "SkillPath",
  slug: "skillpath",
  scheme: "skillpath",
  version: "0.0.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  // TODO(spec): iOS is deferred. To add it, list "ios" here and set ios.bundleIdentifier.
  platforms: ["android"],
  android: { package: appId },
  plugins: ["expo-router", "expo-secure-store"],
};

export default config;
