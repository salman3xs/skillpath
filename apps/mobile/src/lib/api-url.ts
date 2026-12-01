/**
 * Where the API lives. A release build needs an explicit https address. In development the app
 * defaults to the computer that serves it, because "localhost" on a phone means the phone.
 */
export function resolveApiUrl({
  configured,
  devHost,
  isDev,
}: {
  configured: string | undefined;
  /** "host:port" of the Expo development server. */
  devHost: string | undefined;
  isDev: boolean;
}): string {
  if (configured) {
    if (!isDev && !configured.startsWith("https://")) {
      throw new Error("EXPO_PUBLIC_API_URL must start with https:// in a release build.");
    }
    return configured;
  }
  const host = devHost?.split(":")[0];
  if (isDev && host) return `http://${host}:3000`;
  throw new Error("Set EXPO_PUBLIC_API_URL to the address of your SkillPath server.");
}
