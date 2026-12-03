import { cardGroups, type Lesson, type QuizResult } from "@skillpath/api-contract";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { api } from "../../lib/api";
import { Deck, type Step } from "../../lib/deck";
import { useAction, useLoad } from "../../lib/hooks";
import {
  CardGroup,
  ExplainDifferently,
  Interview,
  Listen,
  OwnWords,
  Scenario,
  ShareAndRate,
  Task,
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
  const [step, setStep] = useState<string | null>(null);

  if (!lesson) {
    return (
      <Screen>
        <ErrorText message={error} />
        {error ? (
          <Button title="Try again" onPress={() => void reload()} />
        ) : (
          <>
            <ActivityIndicator size="large" color={colors.mintDeep} />
            <Text style={styles.text}>
              Preparing your lesson. The first time takes a few minutes while it is written and
              checked.
            </Text>
          </>
        )}
      </Screen>
    );
  }
  const answered = lesson.questions.every((q) => picked[q.id] !== undefined);
  const reveal = (q: Lesson["questions"][number]) => {
    const row = result?.results.find((r) => r.questionId === q.id);
    return {
      correctIndex: row?.correctIndex ?? q.correctIndex,
      explanation: row?.explanation ?? q.explanation,
    };
  };
  const showing = lesson.done || result !== null;

  const steps: Step[] = [];
  if (lesson.warmup && !result) {
    steps.push({
      id: "warmup",
      title: "Warm up",
      content: <WarmUp warmup={lesson.warmup} />,
    });
  }
  steps.push({
    id: "lesson",
    title: "Read",
    content: (
      <>
        <Listen text={`${lesson.title}.\n${lesson.body}\n${lesson.takeaway}`} />
        {paragraphs(lesson.body).map((p) => (
          <Text key={p} style={styles.text}>
            {p}
          </Text>
        ))}
      </>
    ),
  });
  steps.push({
    id: "explain",
    title: "Understand it",
    content: (
      <>
        <ExplainDifferently lesson={lesson} reload={reload} />
        <View style={[styles.card, styles.takeaway]}>
          <Text style={styles.text}>
            <Text style={styles.strong}>Remember: </Text>
            {lesson.takeaway}
          </Text>
        </View>
      </>
    ),
  });
  for (const [kind, heading] of cardGroups) {
    if (!lesson.cards.some((c) => c.kind === kind)) continue;
    steps.push({
      id: kind,
      title: heading,
      content: <CardGroup lesson={lesson} kind={kind} heading={heading} />,
    });
  }
  steps.push({
    id: "scenario",
    title: "What would you do?",
    content: <Scenario lesson={lesson} />,
  });
  steps.push({
    id: "quiz",
    title: "Quiz",
    content: (
      <>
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
                    style={[
                      styles.choice,
                      chosen && styles.choicePicked,
                      right && styles.choiceRight,
                    ]}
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
        {!showing && (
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
        )}
      </>
    ),
  });
  if (lesson.done) {
    steps.push(
      {
        id: "task",
        title: "Try it at work",
        content: <Task lesson={lesson} reload={reload} />,
      },
      {
        id: "words",
        title: "In your own words",
        content: <OwnWords lesson={lesson} reload={reload} />,
      },
      {
        id: "interview",
        title: "Interview question",
        content: <Interview lesson={lesson} />,
      },
    );
  }
  steps.push({
    id: "finish",
    title: "Wrap up",
    content: (
      <>
        <ShareAndRate lesson={lesson} reload={reload} />
        <Button title="Back to today" onPress={() => router.replace("/")} />
      </>
    ),
  });

  return (
    <Screen topOn={step}>
      <Text style={styles.title}>{lesson.title}</Text>
      <Text style={styles.note}>
        {lesson.kind === "review" ? "Review" : "New today"} in {lesson.skill}, {lesson.level} level
      </Text>
      {lesson.why && <Text style={styles.strong}>{lesson.why}</Text>}
      <Deck steps={steps} current={step} onChange={setStep} />
    </Screen>
  );
}
