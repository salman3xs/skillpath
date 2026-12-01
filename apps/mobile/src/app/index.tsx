import { Text } from "react-native";
import { useSession } from "../lib/session";
import { Button, Screen, styles } from "../lib/ui";

export default function HomeScreen() {
  const { state, signOut } = useSession();
  if (state.status !== "signed-in") return null;

  return (
    <Screen>
      <Text style={styles.title}>You are signed in</Text>
      <Text style={styles.text}>{state.user.email}</Text>
      <Text style={styles.text}>Resume upload arrives in a later milestone.</Text>
      <Button title="Sign out" onPress={() => void signOut()} secondary />
    </Screen>
  );
}
