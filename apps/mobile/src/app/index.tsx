import { router } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { api } from "../lib/api";
import { useAction, useLoad } from "../lib/hooks";
import { useSession } from "../lib/session";
import { Button, colors, ErrorText, Screen, styles } from "../lib/ui";

async function load(token: string) {
  const mine = await api.mySkills(token);
  return { mine, today: mine.confirmed ? await api.today(token) : null };
}

export default function TodayScreen() {
  const { signOut } = useSession();
  const { data, error, reload } = useLoad(
    load,
    ({ today }) => Boolean(today?.preparing.length) && !today!.researchLimited,
  );
  const action = useAction();

  const footer = (
    <Button title="Sign out" onPress={() => void signOut()} secondary />
  );

  if (!data) {
    return (
      <Screen>
        <ErrorText message={error} />
        {error ? (
          <Button title="Try again" onPress={() => void reload()} />
        ) : (
          <ActivityIndicator size="large" color={colors.mintDeep} />
        )}
        {footer}
      </Screen>
    );
  }
  const { mine, today } = data;

  // The resume comes first; nothing else opens until its skills are confirmed.
  if (!today) {
    const read = mine.resume?.status === "parsed";
    return (
      <Screen>
        <Text style={styles.title}>{read ? "Check your skills" : "Start with your resume"}</Text>
        <Text style={styles.text}>
          {read
            ? "Confirm what we found before choosing a role."
            : "We read it to find the skills you already have."}
        </Text>
        <Button
          title={read ? "Check my skills" : "Upload resume"}
          onPress={() => router.push(read ? "/skills" : "/resume")}
        />
        {footer}
      </Screen>
    );
  }

  const confirmed = today.targets.filter((t) => t.confirmed);
  if (confirmed.length === 0) {
    const draft = today.targets[0];
    return (
      <Screen>
        <Text style={styles.title}>Where do you want to go?</Text>
        <Button
          title={draft ? `Review path: ${draft.role}` : "Choose a role"}
          onPress={() => router.push(draft ? `/target/${draft.id}` : "/roles")}
        />
        <Button title="My skills" onPress={() => router.push("/skills")} secondary />
        {footer}
      </Screen>
    );
  }

  return (
    <Screen>
      <ErrorText message={action.error ?? error} />
      {today.streak > 0 && (
        <Text style={styles.note}>
          {today.streak} day{today.streak === 1 ? "" : "s"} in a row. Keep it going.
        </Text>
      )}
      {today.followUp && (
        <View style={styles.card}>
          <Text style={styles.heading}>Did you try it?</Text>
          <Text style={styles.text}>{today.followUp.task}</Text>
          <Text style={styles.note}>From “{today.followUp.topic}”</Text>
          <View style={styles.row}>
            {[true, false].map((tried) => (
              <Button
                key={String(tried)}
                small
                secondary
                title={tried ? "Yes" : "Not yet"}
                disabled={action.busy}
                onPress={() =>
                  void action.run(async (token) => {
                    await api.markTried(token, today.followUp!.itemId, tried);
                    await reload();
                  })
                }
              />
            ))}
          </View>
        </View>
      )}
      {confirmed
        .filter((t) => t.checkDue)
        .map((t) => (
          <View key={t.id} style={styles.card}>
            <Text style={styles.text}>Check whether the skills for {t.role} have changed?</Text>
            <Button
              title="Check now"
              secondary
              disabled={action.busy}
              onPress={() =>
                void action.run(async (token) => {
                  const { id } = await api.startCheck(token, t.id);
                  router.push(`/check/${id}`);
                })
              }
            />
          </View>
        ))}

      {today.due.map((item) => (
        <View key={item.id} style={[styles.card, item.kind === "review" && styles.review]}>
          <Text style={styles.heading}>{item.topic}</Text>
          <Text style={styles.note}>
            {item.kind === "review" ? "Review" : "New today"} in {item.skill}, {item.level} level
          </Text>
          <Text style={styles.text}>{item.description}</Text>
          <Button
            title={item.kind === "review" ? "Start review" : "Start lesson"}
            onPress={() => router.push(`/lesson/${item.id}`)}
          />
        </View>
      ))}

      {today.preparing.length > 0 && (
        <Text style={styles.text}>
          {today.researchLimited
            ? `Today's research limit is reached. Topics for ${today.preparing.join(", ")} will be prepared tomorrow.`
            : `Preparing your topics for ${today.preparing.join(", ")}…`}
        </Text>
      )}
      {today.due.length === 0 && today.preparing.length === 0 && (
        <Text style={styles.success}>
          {today.learnedToday
            ? "Done for today. Your next topic comes tomorrow."
            : "Nothing is waiting today."}
        </Text>
      )}

      {today.upcoming.length > 0 && <Text style={styles.strong}>Up next</Text>}
      {today.upcoming.map((item) => (
        <Text key={item.id} style={styles.text}>
          {item.date.slice(8)}/{item.date.slice(5, 7)}  {item.topic}
        </Text>
      ))}

      <View style={styles.card}>
        <Text style={styles.heading}>Your week</Text>
        <Text style={styles.text}>
          {today.week.days} of {today.week.goal} days in the last seven.
          {today.week.days >= today.week.goal ? " Weekly goal reached." : ""}
        </Text>
        {today.week.topics.map((topic) => (
          <Text key={topic} style={styles.note}>
            - {topic}
          </Text>
        ))}
        <Text style={styles.note}>One missed day in seven does not break your streak.</Text>
      </View>

      <Text style={styles.strong}>Your paths</Text>
      {today.progress.map((p) => (
        <Button
          key={p.targetId}
          title={`${p.role}: ${p.learned} of ${p.total} topics`}
          secondary
          onPress={() => router.push(`/target/${p.targetId}`)}
        />
      ))}
      <Button title="Add a role" onPress={() => router.push("/roles")} secondary />
      <Button title="My skills" onPress={() => router.push("/skills")} secondary />
      <Button title="Reminders" onPress={() => router.push("/settings")} secondary />
      {footer}
    </Screen>
  );
}
