import type { Lesson, QuizResult } from "@skillpath/api-contract";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { api } from "../../lib/api";
import { useAction, useLoad } from "../../lib/hooks";
import {
  AfterLesson,
  ExplainDifferently,
  Listen,
  Practice,
  ShareAndRate,
  WarmUp,
} from "../../lib/lesson-parts";
import { Button, colors, ErrorText, Screen, styles } from "../../lib/ui";

const paragraphs = (body: string) => body.split(/\n{2,}/).filter(Boolean);

export default function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: lesson, error, reload } = useLoad((token) => api.lesson(token, id));
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const action = useAction();

  if (!lesson) {
    return (
      <Screen>
        <ErrorText message={error} />
        {error ? <Button title="Try again" onPress={() => void reload()} /> : (
          <>
            <ActivityIndicator size="large" color={colors.mintDeep} />
            <Text style={styles.text}>Preparing your lesson. The first time takes a few minutes while it is written and checked.</Text>
          </>
        )}
      </Screen>
    );
  }
  const answered = lesson.questions.every((q) => picked[q.id] !== undefined);
  const reveal = (q: Lesson["questions"][number]) => {
    const row = result?.results.find((r) => r.questionId === q.id);
    return { correctIndex: row?.correctIndex ?? q.correctIndex, explanation: row?.explanation ?? q.explanation };
  };
  const showing = lesson.done || result !== null;

  return (
    <Screen>
      <Text style={styles.title}>{lesson.title}</Text>
      <Text style={styles.note}>
        {lesson.kind === "review" ? "Review" : "New today"} in {lesson.skill}, {lesson.level} level
      </Text>
      {lesson.why && <Text style={styles.strong}>{lesson.why}</Text>}
      {lesson.warmup && !result && <WarmUp warmup={lesson.warmup} />}
      <Listen text={`${lesson.title}.\n${lesson.body}\n${lesson.takeaway}`} />
      {paragraphs(lesson.body).map((p) => (
        <Text key={p} style={styles.text}>{p}</Text>
      ))}
      <ExplainDifferently lesson={lesson} reload={reload} />
      <View style={[styles.card, styles.takeaway]}>
        <Text style={styles.text}>
          <Text style={styles.strong}>Remember: </Text>
          {lesson.takeaway}
        </Text>
      </View>

      <Practice lesson={lesson} />

      {result && (
        <Text style={styles.success}>
          You got {result.correct} of {result.total} right.
        </Text>
      )}
      <Text style={styles.heading}>{showing ? "The answers" : "Quick quiz"}</Text>
      {lesson.questions.map((q, n) => {
        const { correctIndex, explanation } = reveal(q);
        return (
          <View key={q.id} style={styles.card}>
            <Text style={styles.strong}>
              {n + 1}. {q.question}
            </Text>
            {q.options.map((option, i) => {
              const right = showing && i === correctIndex;
              const chosen = picked[q.id] === i;
              return (
                <Pressable
                  key={option}
                  disabled={showing}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: chosen }}
                  onPress={() => setPicked((p) => ({ ...p, [q.id]: i }))}
                  style={[styles.choice, chosen && styles.choicePicked, right && styles.choiceRight]}
                >
                  <Text style={styles.text}>
                    {option}
                    {right ? " (right answer)" : ""}
                  </Text>
                </Pressable>
              );
            })}
            {showing && explanation && <Text style={styles.note}>{explanation}</Text>}
          </View>
        );
      })}
      <ErrorText message={action.error} />
      {showing ? (
        <>
          {lesson.done && <AfterLesson lesson={lesson} reload={reload} />}
          <ShareAndRate lesson={lesson} reload={reload} />
          <Button title="Back to today" onPress={() => router.replace("/")} />
        </>
      ) : (
        <>
        <Button
          title={action.busy ? "Checking…" : "Finish"}
          disabled={!answered || action.busy}
          onPress={() =>
            void action.run(async (token) => {
              setResult(await api.submitQuiz(token, lesson.itemId, picked));
              await reload();
            })
          }
        />
        <ShareAndRate lesson={lesson} reload={reload} />
        </>
      )}
    </Screen>
  );
}
