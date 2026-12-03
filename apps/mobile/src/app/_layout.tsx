import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator } from "react-native";
import { SessionProvider, useSession } from "../lib/session";
import { Button, colors, ErrorText, Screen } from "../lib/ui";

function Routes() {
  const { state, retry, signOut } = useSession();

  if (state.status === "loading") {
    return (
      <Screen centered>
        <ActivityIndicator size="large" color={colors.mintDeep} />
      </Screen>
    );
  }

  if (state.status === "offline") {
    return (
      <Screen centered>
        <ErrorText message={state.message} />
        <Button title="Try again" onPress={retry} />
        <Button title="Sign out" onPress={() => void signOut()} secondary />
      </Screen>
    );
  }

  const signedIn = state.status === "signed-in";
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.ink,
        contentStyle: { backgroundColor: colors.paper },
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" options={{ title: "Today" }} />
        <Stack.Screen name="resume" options={{ title: "Resume" }} />
        <Stack.Screen name="skills" options={{ title: "Your skills" }} />
        <Stack.Screen name="roles" options={{ title: "Target role" }} />
        <Stack.Screen name="target/[id]" options={{ title: "Skill path" }} />
        <Stack.Screen name="check/[id]" options={{ title: "Market check" }} />
        <Stack.Screen name="lesson/[id]" options={{ title: "Lesson" }} />
        <Stack.Screen name="settings" options={{ title: "Reminders" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Routes />
    </SessionProvider>
  );
}
