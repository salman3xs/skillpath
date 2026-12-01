import { router } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { api } from "../lib/api";
import { useAction, useLoad } from "../lib/hooks";
import { Button, ErrorText, Input, Screen, styles } from "../lib/ui";

async function load(token: string) {
  const [targets, suggestions] = await Promise.all([
    api.targets(token),
    api.suggestions(token),
  ]);
  return { targets, suggestions };
}

export default function RolesScreen() {
  const [term, setTerm] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const { data, error } = useLoad(load);
  const action = useAction();

  const choose = (text: string) =>
    action.run(async (token) => {
      setChoices([]);
      const result = await api.resolve(token, "role", text);
      if (result.status === "ambiguous") return setChoices(result.choices);
      if (result.status === "rejected") {
        return action.setError(
          result.reason === "daily_limit"
            ? "You have added many new roles today. Try again tomorrow."
            : `"${text}" does not look like a job role.`,
        );
      }
      const { id } = await api.createTarget(token, result.id);
      router.replace(`/target/${id}`);
    });

  return (
    <Screen>
      <ErrorText message={action.error ?? error} />
      {data?.targets.map((target) => (
        <Button
          key={target.id}
          secondary
          title={`${target.role}${target.confirmedAt ? "" : " (not confirmed)"}`}
          onPress={() => router.push(`/target/${target.id}`)}
        />
      ))}
      <Text style={styles.strong}>Which role do you want?</Text>
      <Input
        accessibilityLabel="Target role"
        placeholder="For example, HR Manager"
        maxLength={120}
        value={term}
        onChangeText={setTerm}
      />
      <Button
        title={action.busy ? "Looking…" : "Continue"}
        disabled={action.busy || !term.trim()}
        onPress={() => void choose(term.trim())}
      />
      {choices.length > 0 && <Text style={styles.text}>Which do you mean?</Text>}
      {choices.map((choice) => (
        <Button key={choice} title={choice} secondary onPress={() => void choose(choice)} />
      ))}
      {Boolean(data?.suggestions.length) && (
        <Text style={styles.strong}>Suggested from your resume</Text>
      )}
      {data?.suggestions.map((name) => (
        <Button
          key={name}
          title={name}
          secondary
          disabled={action.busy}
          onPress={() => void choose(name)}
        />
      ))}
    </Screen>
  );
}
