import type { CheckView } from "@skillpath/api-contract";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Switch, Text, View } from "react-native";
import { api } from "../../lib/api";
import { useAction, useLoad } from "../../lib/hooks";
import { Button, colors, ErrorText, Screen, styles } from "../../lib/ui";

const describe = (change: CheckView["changes"][number]) =>
  change.type === "new"
    ? "Newly asked for. It will be added to the end of your path."
    : change.type === "rising"
      ? "Asked for more. It will move up."
      : "No longer among the top skills. It will be removed.";

export default function CheckScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [accepted, setAccepted] = useState<string[]>([]);
  const { data: check, error } = useLoad(
    (token) => api.check(token, id),
    (c) => c.state === "researching",
  );
  const action = useAction();

  if (!check) {
    return (
      <Screen>
        <ErrorText message={error} />
        {!error && <ActivityIndicator size="large" color={colors.mintDeep} />}
      </Screen>
    );
  }
  const open = check.state === "ready" && !check.decided && check.changes.length > 0;

  return (
    <Screen>
      <ErrorText message={action.error ?? error} />
      {check.state === "researching" && <Text style={styles.text}>{check.stage}…</Text>}
      {check.state === "failed" && (
        <Text style={styles.text}>The research did not finish. Start the check again.</Text>
      )}
      {check.state === "ready" && check.changes.length === 0 && (
        <Text style={styles.success}>
          Nothing has changed. Your path matches the current market.
        </Text>
      )}
      {check.state === "ready" && check.decided && check.changes.length > 0 && (
        <Text style={styles.text}>You have already answered this check.</Text>
      )}
      {open && (
        <>
          <Text style={styles.text}>
            Recommended skills as per the current market. Switch on the changes you want.
          </Text>
          {check.changes.map((change) => (
            <View key={change.skillId} style={styles.card}>
              <View style={styles.row}>
                <Switch
                  accessibilityLabel={`Accept the change to ${change.name}`}
                  value={accepted.includes(change.skillId)}
                  onValueChange={(on) =>
                    setAccepted((list) =>
                      on ? [...list, change.skillId] : list.filter((s) => s !== change.skillId),
                    )
                  }
                />
                <Text style={styles.strong}>{change.name}</Text>
              </View>
              <Text style={styles.note}>{describe(change)}</Text>
            </View>
          ))}
          <Button
            title="Apply chosen changes"
            disabled={action.busy}
            onPress={() =>
              void action.run(async (token) => {
                await api.decideCheck(token, check.id, accepted);
                router.dismissTo("/");
              })
            }
          />
        </>
      )}
      <Button title="Back" secondary onPress={() => router.back()} />
    </Screen>
  );
}
