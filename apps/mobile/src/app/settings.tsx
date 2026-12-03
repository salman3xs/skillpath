import { useEffect, useState } from "react";
import { ActivityIndicator, Switch, Text, TextInput, View } from "react-native";
import { api } from "../lib/api";
import { useAction, useLoad } from "../lib/hooks";
import { enableReminders } from "../lib/notifications";
import { useSession } from "../lib/session";
import { Button, colors, ErrorText, Screen, styles } from "../lib/ui";

export default function SettingsScreen() {
  const { token } = useSession();
  const { data, error, reload } = useLoad((t) => api.settings(t));
  const [time, setTime] = useState("");
  const [zone, setZone] = useState("");
  const [paused, setPaused] = useState(false);
  const [goal, setGoal] = useState(5);
  const [note, setNote] = useState<string | null>(null);
  const action = useAction();

  useEffect(() => {
    if (!data) return;
    setTime(data.notifyTime);
    setZone(data.timezone);
    setPaused(data.paused);
    setGoal(data.weeklyGoal);
  }, [data]);

  if (!data) {
    return (
      <Screen>
        <ErrorText message={error} />
        {!error && <ActivityIndicator size="large" color={colors.mintDeep} />}
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={styles.text}>
        One reminder a day when a lesson is waiting. {data.devices} device
        {data.devices === 1 ? "" : "s"} will receive it.
      </Text>
      <ErrorText message={action.error} />
      <Text style={styles.strong}>Time (24 hour, for example 08:30)</Text>
      <TextInput value={time} onChangeText={setTime} style={styles.input} autoCapitalize="none" />
      <Text style={styles.strong}>Time zone</Text>
      <TextInput value={zone} onChangeText={setZone} style={styles.input} autoCapitalize="none" />
      <Text style={styles.strong}>Weekly goal: days a week</Text>
      <View style={styles.row}>
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <Button
            key={n}
            small
            secondary={goal !== n}
            title={String(n)}
            label={`${n} days a week`}
            onPress={() => setGoal(n)}
          />
        ))}
      </View>
      <View style={styles.row}>
        <Switch value={paused} onValueChange={setPaused} accessibilityLabel="Pause reminders" />
        <Text style={styles.text}>Pause reminders</Text>
      </View>
      <Button
        title="Save"
        disabled={action.busy}
        onPress={() =>
          void action.run(async (t) => {
            await api.saveSettings(t, { notifyTime: time, timezone: zone, paused, weeklyGoal: goal });
            setNote("Saved.");
            await reload();
          })
        }
      />
      <Button
        title="Turn on reminders on this phone"
        secondary
        onPress={() =>
          void (async () => {
            setNote((token && (await enableReminders(token))) || "Done. This phone will get your reminder.");
            await reload();
          })()
        }
      />
      {note && <Text style={styles.success}>{note}</Text>}
    </Screen>
  );
}
