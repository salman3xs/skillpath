import type { Lesson } from "@skillpath/api-contract";
import * as Speech from "expo-speech";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, Share, Text, View } from "react-native";
import { api, apiUrl } from "./api";
import { useAction } from "./hooks";
import { Button, ErrorText, Input, styles } from "./ui";

/** Something that opens in place. */
export function Reveal({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.choice}
      >
        <Text style={styles.strong}>
          {title} {open ? "−" : "+"}
        </Text>
      </Pressable>
      {open && children}
    </View>
  );
}

/** Reads the lesson aloud with the phone's own voice. */
export function Listen({ text }: { text: string }) {
  const [playing, setPlaying] = useState(false);
  // Leaving the screen stops the voice.
  useEffect(() => () => void Speech.stop(), []);
  return (
    <Button
      small
      secondary
      title={playing ? "Stop listening" : "Listen to this lesson"}
      onPress={() => {
        void Speech.stop();
        if (playing) return setPlaying(false);
        Speech.speak(text.slice(0, Speech.maxSpeechInputLength), {
          onDone: () => setPlaying(false),
        });
        setPlaying(true);
      }}
    />
  );
}

export function WarmUp({ warmup }: { warmup: NonNullable<Lesson["warmup"]> }) {
  return (
    <View style={[styles.card, styles.review]}>
      <Text style={styles.heading}>Warm up first</Text>
      <Text style={styles.text}>
        From “{warmup.topic}”: {warmup.question}
      </Text>
      {warmup.options.map((option) => (
        <Text key={option} style={styles.text}>
          - {option}
        </Text>
      ))}
      <Reveal title="Show the answer">
        <Text style={styles.text}>
          <Text style={styles.strong}>{warmup.options[warmup.correctIndex]}. </Text>
          {warmup.explanation}
        </Text>
      </Reveal>
    </View>
  );
}

interface PartProps {
  lesson: Lesson;
  /** Reads the lesson again after something was saved. */
  reload: () => Promise<void>;
}

export function ExplainDifferently({ lesson, reload }: PartProps) {
  const [job, setJob] = useState("");
  const action = useAction();
  return (
    <View style={{ gap: 8 }}>
      <Reveal title="Say it more simply">
        <Text style={styles.text}>{lesson.simpler}</Text>
      </Reveal>
      <Reveal title="Give me another example">
        <Text style={styles.text}>{lesson.example}</Text>
      </Reveal>
      <Reveal title="Use my job">
        {lesson.jobExample && (
          <Text style={styles.text}>
            <Text style={styles.strong}>For a {lesson.jobExample.job}: </Text>
            {lesson.jobExample.text}
          </Text>
        )}
        <Input
          accessibilityLabel="Your job"
          placeholder="For example, shop supervisor"
          maxLength={80}
          value={job}
          onChangeText={setJob}
        />
        <ErrorText message={action.error} />
        <Button
          secondary
          title={action.busy ? "Writing…" : "Show an example for my job"}
          disabled={action.busy || !job.trim()}
          onPress={() =>
            void action.run(async (token) => {
              await api.coach(token, lesson.itemId, "job", job.trim());
              await reload();
            })
          }
        />
      </Reveal>
    </View>
  );
}

/** The cards of one kind, such as the words colleagues use. */
export function CardGroup({
  lesson,
  kind,
  heading,
}: {
  lesson: Lesson;
  kind: Lesson["cards"][number]["kind"];
  heading: string;
}) {
  const cards = lesson.cards.filter((c) => c.kind === kind);
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.heading}>{heading}</Text>
      {cards.map((c) => (
        <Reveal key={c.front} title={c.front}>
          {c.weak && <Text style={styles.note}>Vague: “{c.weak}”</Text>}
          {kind === "message" && <Text style={styles.text}>Clearer: “{c.example}”</Text>}
          <Text style={styles.text}>{c.meaning}</Text>
          {kind === "term" && <Text style={styles.note}>“{c.example}”</Text>}
          {kind === "ai" && c.example && (
            <>
              {/* Selectable, so it can be copied into an AI app. */}
              <Text selectable style={styles.success}>
                {c.example}
              </Text>
              <Text style={styles.strong}>How to check the answer is correct</Text>
              {c.verify?.map((step, i) => (
                <Text key={step} style={styles.text}>
                  {i + 1}. {step}
                </Text>
              ))}
              <Text style={styles.note}>
                Never paste names or private company information into an AI tool.
              </Text>
            </>
          )}
        </Reveal>
      ))}
    </View>
  );
}

export function Scenario({ lesson }: { lesson: Lesson }) {
  const [picked, setPicked] = useState<number | null>(null);
  const choice = picked === null ? null : lesson.scenario.choices[picked];
  return (
    <>
      <Text style={styles.heading}>What would you do?</Text>
      <Text style={styles.text}>{lesson.scenario.situation}</Text>
      {lesson.scenario.choices.map((c, i) => (
        <Pressable
          key={c.text}
          accessibilityRole="button"
          onPress={() => setPicked(i)}
          style={[styles.choice, picked === i && styles.choicePicked]}
        >
          <Text style={styles.text}>{c.text}</Text>
        </Pressable>
      ))}
      {choice && (
        <Text style={choice.best ? styles.success : styles.text}>
          <Text style={styles.strong}>
            {choice.best ? "A good choice. " : "There is a better way. "}
          </Text>
          {choice.outcome}
        </Text>
      )}
    </>
  );
}

/** What follows the quiz: the task, the learner's own words and an interview question. */
export function Task({ lesson, reload }: PartProps) {
  const action = useAction();
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.heading}>Try it at work</Text>
        <Text style={styles.text}>{lesson.task}</Text>
        {lesson.tried === null ? (
          <Button
            secondary
            title="I tried it"
            disabled={action.busy}
            onPress={() =>
              void action.run(async (token) => {
                await api.markTried(token, lesson.itemId, true);
                await reload();
              })
            }
          />
        ) : (
          <Text style={styles.success}>
            {lesson.tried ? "You tried it." : "Noted. It is still worth a go."}
          </Text>
        )}
      </View>
      <ErrorText message={action.error} />
    </>
  );
}

export function OwnWords({ lesson, reload }: PartProps) {
  const [words, setWords] = useState(lesson.ownWords?.text ?? "");
  const action = useAction();
  const save = (run: (token: string) => Promise<void>) =>
    void action.run(async (token) => {
      await run(token);
      await reload();
    });
  return (
    <>
      <Text style={styles.heading}>Say it in your own words</Text>
      <Text style={styles.note}>Explain this to a new colleague in two sentences.</Text>
      {lesson.ownWords && <Text style={styles.success}>{lesson.ownWords.feedback}</Text>}
      <Input
        accessibilityLabel="Your explanation"
        multiline
        maxLength={1000}
        value={words}
        onChangeText={setWords}
      />
      <ErrorText message={action.error} />
      <Button
        secondary
        title={action.busy ? "Working…" : "Get feedback"}
        disabled={action.busy || !words.trim()}
        onPress={() => save((t) => api.coach(t, lesson.itemId, "own_words", words.trim()))}
      />
    </>
  );
}

export function Interview({ lesson }: { lesson: Lesson }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.heading}>Interview question</Text>
      <Text style={styles.strong}>{lesson.interview.question}</Text>
      <Reveal title="Show a good answer">
        <Text style={styles.text}>{lesson.interview.answer}</Text>
      </Reveal>
    </View>
  );
}

export function ShareAndRate({ lesson, reload }: PartProps) {
  const [report, setReport] = useState("");
  const action = useAction();
  const rate = (change: { helpful?: boolean; report?: string }) =>
    void action.run(async (token) => {
      await api.rateLesson(token, lesson.itemId, change);
      await reload();
    });
  const url = `${apiUrl.replace(/\/$/, "")}${lesson.sharePath}${lesson.done ? "?done=1" : ""}`;
  const text = lesson.done
    ? `I just learned "${lesson.title}" (${lesson.skill}) on SkillPath.`
    : `A short lesson on ${lesson.skill}: ${lesson.title}`;

  return (
    <>
      <Button
        secondary
        title={lesson.done ? "Share what you learned" : "Share this lesson"}
        // The phone's share sheet lists the social apps installed on it.
        onPress={() => void Share.share({ message: `${text} ${url}` })}
      />
      <Text style={styles.note}>
        Written and checked by AI, not by a person. Confirm anything important with an official
        source.
      </Text>
      <Text style={styles.strong}>Was this lesson helpful?</Text>
      <View style={styles.row}>
        {[true, false].map((value) => (
          <Button
            key={String(value)}
            small
            secondary={lesson.helpful !== value}
            title={value ? "Yes" : "No"}
            disabled={action.busy}
            onPress={() => rate({ helpful: value })}
          />
        ))}
      </View>
      {lesson.reported ? (
        <Text style={styles.success}>Your report is saved. An admin can read it.</Text>
      ) : (
        <Reveal title="Report a mistake">
          <Input
            accessibilityLabel="What is wrong"
            multiline
            maxLength={1000}
            value={report}
            onChangeText={setReport}
          />
          <Button
            secondary
            title="Send report"
            disabled={action.busy || !report.trim()}
            onPress={() => rate({ report: report.trim() })}
          />
        </Reveal>
      )}
      <ErrorText message={action.error} />
    </>
  );
}
