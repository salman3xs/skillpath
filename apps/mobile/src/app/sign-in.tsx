import { ApiError } from "@skillpath/api-contract";
import { useState } from "react";
import { Text, TextInput } from "react-native";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { Button, Screen, styles } from "../lib/ui";

export default function SignInScreen() {
  const { signIn } = useSession();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const sendCode = () =>
    run(async () => {
      await api.requestCode(email.trim());
      setCode("");
      setStep("code");
    });

  const checkCode = () => run(async () => signIn(await api.verifyCode(email.trim(), code)));

  if (step === "email") {
    return (
      <Screen centered>
        <Text style={styles.title}>SkillPath</Text>
        <Text style={styles.text}>Five minutes a day towards the role you want.</Text>
        {error && <Text style={styles.error}>{error}</Text>}
        <TextInput
          accessibilityLabel="Email address"
          placeholder="Email address"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          style={styles.input}
        />
        <Button title="Email me a code" onPress={sendCode} disabled={busy || !email.trim()} />
      </Screen>
    );
  }

  return (
    <Screen centered>
      <Text style={styles.title}>Enter your code</Text>
      <Text style={styles.text}>We sent a 6-digit code to {email.trim()}.</Text>
      {__DEV__ && (
        <Text style={styles.text}>Development: the code is printed in the server terminal.</Text>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
      <TextInput
        accessibilityLabel="6-digit code"
        placeholder="123456"
        autoComplete="one-time-code"
        keyboardType="number-pad"
        maxLength={6}
        value={code}
        onChangeText={setCode}
        style={styles.input}
      />
      <Button title="Sign in" onPress={checkCode} disabled={busy || code.length !== 6} />
      <Button title="Send a new code" onPress={sendCode} disabled={busy} secondary />
      <Button
        title="Use another email"
        onPress={() => {
          setError(null);
          setStep("email");
        }}
        disabled={busy}
        secondary
      />
    </Screen>
  );
}
