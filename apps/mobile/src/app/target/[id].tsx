import { everyJobSkills, type TargetView } from "@skillpath/api-contract";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api } from "../../lib/api";
import { useAction, useLoad } from "../../lib/hooks";
import { applyEdit, type Edit } from "../../lib/path-edit";
import { Button, colors, ErrorText, Input, Screen, styles } from "../../lib/ui";

function why(skill: TargetView["skills"][number], view: TargetView) {
  if (skill.origin === "user") return "Added by you.";
  const asked =
    skill.share === null
      ? view.evidence === "model"
        ? "Estimated by AI."
        : "No longer in recent job posts."
      : `Asked in ${Math.round(skill.share * 100)}% of recent job posts.`;
  return `${asked} ${skill.reason ?? ""}`;
}

export default function TargetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [term, setTerm] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const { data: view, error, reload, setData } = useLoad(
    (token) => api.targetPath(token, id),
    (v) => v.state === "researching",
  );
  const action = useAction();

  if (!view) {
    return (
      <Screen>
        <ErrorText message={error} />
        {!error && <ActivityIndicator size="large" color={colors.mintDeep} />}
      </Screen>
    );
  }

  const save = async (token: string, edit: Edit) =>
    setData(await api.savePath(token, view.id, applyEdit(view.skills, edit)));
  const change = (edit: Edit) => void action.run((token) => save(token, edit));
  const add = (text: string) =>
    action.run(async (token) => {
      setChoices([]);
      const result = await api.resolve(token, "skill", text);
      if (result.status === "ambiguous") return setChoices(result.choices);
      if (result.status === "rejected") {
        return action.setError(`"${text}" could not be added.`);
      }
      await save(token, { type: "add", skillId: result.id });
      setTerm("");
    });

  const kept = view.skills.filter((s) => s.status !== "removed");
  const removed = view.skills.filter((s) => s.status === "removed");

  return (
    <Screen>
      <Text style={styles.title}>{view.role}</Text>
      <ErrorText message={action.error ?? error} />

      {view.state === "researching" && (
        <>
          <ActivityIndicator size="large" color={colors.mintDeep} />
          <Text style={styles.text}>{view.stage}…</Text>
          <Text style={styles.note}>
            We are reading current job posts. This usually takes under a minute.
          </Text>
        </>
      )}

      {view.state === "failed" && (
        <>
          <ErrorText message={view.error} />
          <Button
            title="Try again"
            disabled={action.busy}
            onPress={() =>
              void action.run(async (token) => {
                await api.retryResearch(token, view.id);
                await reload();
              })
            }
          />
        </>
      )}

      {view.state === "ready" && (
        <>
          <Text style={styles.text}>
            {view.evidence === "jd"
              ? `Recommended from ${view.relevantPosts} recent job posts.`
              : "We found too few job posts for this role, so AI drafted this list."}
          </Text>
          {kept.map((skill, i) => (
            <View key={skill.skillId} style={styles.step}>
              <View style={styles.rail}>
                {i < kept.length - 1 && <View style={styles.stem} />}
                <View
                  style={[
                    styles.node,
                    skill.status === "done" && styles.nodeDone,
                    skill.status === "learning" && styles.nodeNow,
                    skill.status === "known" && styles.nodeKnown,
                  ]}
                >
                  <Text style={[styles.nodeText, skill.status === "done" && styles.nodeTextDone]}>
                    {i + 1}
                  </Text>
                </View>
              </View>
              <View style={[styles.card, styles.stepBody]}>
                <Text style={styles.strong}>{skill.name}</Text>
                {skill.status !== "queued" && (
                  <Text style={styles.note}>
                    {skill.status === "known"
                      ? "You know this"
                      : skill.status === "learning"
                        ? "Learning"
                        : "Done"}
                  </Text>
                )}
                <Text style={styles.note}>{why(skill, view)}</Text>
                <View style={styles.row}>
                  <Button
                    small
                    secondary
                    title="↑"
                    label={`Move ${skill.name} up`}
                    disabled={action.busy || i === 0}
                    onPress={() => change({ type: "move", skillId: skill.skillId, by: -1 })}
                  />
                  <Button
                    small
                    secondary
                    title="↓"
                    label={`Move ${skill.name} down`}
                    disabled={action.busy || i === kept.length - 1}
                    onPress={() => change({ type: "move", skillId: skill.skillId, by: 1 })}
                  />
                  <Button
                    small
                    secondary
                    title={skill.status === "known" ? "Learn it" : "I know this"}
                    label={`${skill.status === "known" ? "Learn" : "I know"} ${skill.name}`}
                    disabled={action.busy}
                    onPress={() =>
                      change({
                        type: "status",
                        skillId: skill.skillId,
                        status: skill.status === "known" ? "queued" : "known",
                      })
                    }
                  />
                  <Button
                    small
                    secondary
                    title="Remove"
                    label={`Remove ${skill.name}`}
                    disabled={action.busy}
                    onPress={() =>
                      change({ type: "status", skillId: skill.skillId, status: "removed" })
                    }
                  />
                </View>
              </View>
            </View>
          ))}
          {removed.map((skill) => (
            <Button
              key={skill.skillId}
              secondary
              small
              title={`Restore ${skill.name}`}
              onPress={() =>
                change({ type: "status", skillId: skill.skillId, status: "queued" })
              }
            />
          ))}

          <Text style={styles.heading}>Useful in every job</Text>
          <Text style={styles.note}>
            Optional. An added skill goes to the end of your path; move it up to start sooner.
          </Text>
          <View style={styles.row}>
            {everyJobSkills
              .filter((n) => !view.skills.some((s) => s.name.toLowerCase() === n.toLowerCase()))
              .map((name) => (
                <Button
                  key={name}
                  small
                  secondary
                  title={name}
                  label={`Add ${name}`}
                  disabled={action.busy}
                  onPress={() => void add(name)}
                />
              ))}
          </View>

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
          {choices.map((choice) => (
            <Button key={choice} title={choice} secondary onPress={() => void add(choice)} />
          ))}

          <Button
            title={view.confirmed ? "Check the current market" : "Confirm my path"}
            disabled={action.busy}
            onPress={() =>
              void action.run(async (token) => {
                if (view.confirmed) {
                  const check = await api.startCheck(token, view.id);
                  router.push(`/check/${check.id}`);
                } else {
                  await api.confirmTarget(token, view.id);
                  router.dismissTo("/");
                }
              })
            }
          />
        </>
      )}

      <Button
        title="Stop targeting this role"
        secondary
        disabled={action.busy}
        onPress={() =>
          void action.run(async (token) => {
            await api.removeTarget(token, view.id);
            router.dismissTo("/");
          })
        }
      />
    </Screen>
  );
}
