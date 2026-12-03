import { type Level, level as levels, type MySkills } from "@skillpath/api-contract";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api } from "../lib/api";
import { useAction, useLoad } from "../lib/hooks";
import { Button, colors, ErrorText, Input, Screen, styles } from "../lib/ui";

type Skill = MySkills["skills"][number];
const nextLevel = (current: Level) =>
  levels.options[(levels.options.indexOf(current) + 1) % levels.options.length]!;

export default function SkillsScreen() {
  // The list being edited. Null until something is changed.
  const [edited, setEdited] = useState<Skill[] | null>(null);
  const [term, setTerm] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const { data, error } = useLoad(api.mySkills);
  const action = useAction();

  if (!data) {
    return (
      <Screen>
        <ErrorText message={error} />
        {!error && <ActivityIndicator size="large" color={colors.mintDeep} />}
      </Screen>
    );
  }
  if (data.resume === null) {
    return (
      <Screen>
        <Text style={styles.text}>Upload your resume first.</Text>
        <Button title="Upload resume" onPress={() => router.replace("/resume")} />
      </Screen>
    );
  }
  const list = edited ?? data.skills;

  const add = (text: string) =>
    action.run(async (token) => {
      setChoices([]);
      const result = await api.resolve(token, "skill", text);
      if (result.status === "ambiguous") return setChoices(result.choices);
      if (result.status === "rejected") {
        return action.setError(
          result.reason === "daily_limit"
            ? "You have added many new skills today. Try again tomorrow."
            : `"${text}" does not look like a skill.`,
        );
      }
      if (!list.some((s) => s.skillId === result.id)) {
        setEdited([
          ...list,
          { skillId: result.id, name: result.name, level: "intermediate" },
        ]);
      }
      setTerm("");
    });

  return (
    <Screen>
      <Text style={styles.text}>
        Remove anything wrong, tap a level to change it, add what is missing, then confirm.
      </Text>
      <ErrorText message={action.error ?? error} />
      {list.map((skill) => (
        <View key={skill.skillId} style={styles.card}>
          <Text style={styles.strong}>{skill.name}</Text>
          <View style={styles.row}>
            <Button
              small
              secondary
              title={skill.level}
              label={`Level of ${skill.name}: ${skill.level}. Change`}
              onPress={() =>
                setEdited(
                  list.map((s) =>
                    s.skillId === skill.skillId ? { ...s, level: nextLevel(s.level) } : s,
                  ),
                )
              }
            />
            <Button
              small
              secondary
              title="Remove"
              label={`Remove ${skill.name}`}
              onPress={() => setEdited(list.filter((s) => s.skillId !== skill.skillId))}
            />
          </View>
        </View>
      ))}

      <Input
        accessibilityLabel="Add a skill"
        placeholder="Add a skill"
        maxLength={120}
        value={term}
        onChangeText={setTerm}
      />
      <Button
        title={action.busy ? "Working…" : "Add"}
        secondary
        disabled={action.busy || !term.trim()}
        onPress={() => void add(term.trim())}
      />
      {choices.length > 0 && <Text style={styles.text}>What do you mean by “{term}”?</Text>}
      {choices.map((choice) => (
        <Button key={choice} title={choice} secondary onPress={() => void add(choice)} />
      ))}

      <Button
        title="Confirm my skills"
        disabled={action.busy || list.length === 0}
        onPress={() =>
          void action.run(async (token) => {
            await api.confirmSkills(
              token,
              list.map(({ skillId, level }) => ({ skillId, level })),
            );
            router.replace("/roles");
          })
        }
      />
      <Button title="Upload a newer resume" secondary onPress={() => router.push("/resume")} />
    </Screen>
  );
}
