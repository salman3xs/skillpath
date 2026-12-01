import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Text } from "react-native";
import { SessionProvider, useSession } from "../lib/session";
import { Button, Screen, styles } from "../lib/ui";

function Routes() {
  const { state, retry, signOut } = useSession();

  if (state.status === "loading") {
    return (
      <Screen>
        <ActivityIndicator size="large" />
      </Screen>
    );
  }

  if (state.status === "offline") {
    return (
      <Screen>
        <Text style={styles.error}>{state.message}</Text>
        <Button title="Try again" onPress={retry} />
        <Button title="Sign out" onPress={() => void signOut()} secondary />
      </Screen>
    );
  }

  const signedIn = state.status === "signed-in";
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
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
