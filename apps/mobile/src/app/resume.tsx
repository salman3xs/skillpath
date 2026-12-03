import { File } from "expo-file-system";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Switch, Text, View } from "react-native";
import { api } from "../lib/api";
import { useAction } from "../lib/hooks";
import { Button, colors, ErrorText, Screen, styles } from "../lib/ui";

const TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export default function ResumeScreen() {
  const [keepText, setKeepText] = useState(false);
  const [reading, setReading] = useState(false);
  const action = useAction();

  const choose = () =>
    action.run(async (token) => {
      // This picker also grants the app permission to read the chosen file.
      const picked = await File.pickFileAsync({ mimeTypes: TYPES });
      if (picked.canceled) return;
      const file = picked.result;

      // The server tells a Word file by its name, which some file providers leave out.
      const name =
        file.type === TYPES[1] && !file.name.toLowerCase().endsWith(".docx")
          ? `${file.name}.docx`
          : file.name;
      const form = new FormData();
      form.append("file", {
        name,
        type: file.type || TYPES[0],
        bytes: () => file.bytes(),
      } as unknown as Blob);
      form.append("keepText", String(keepText));

      setReading(true);
      try {
        const { id } = await api.uploadResume(token, form);
        for (let tries = 0; tries < 60; tries++) {
          await new Promise((done) => setTimeout(done, 2000));
          const resume = await api.resume(token, id);
          if (resume.status === "parsed") return router.replace("/skills");
          if (resume.status === "failed") {
            action.setError(resume.error ?? "That file could not be read. Choose another.");
            return;
          }
        }
        action.setError("Reading is taking long. Check back in a few minutes.");
      } finally {
        setReading(false);
      }
    });

  return (
    <Screen>
      <Text style={styles.title}>Upload your resume</Text>
      <Text style={styles.text}>PDF or Word (.docx), up to 5 MB. You check the skills next.</Text>
      <ErrorText message={action.error} />
      <View style={styles.row}>
        <Switch
          value={keepText}
          onValueChange={setKeepText}
          accessibilityLabel="Keep the text of my resume on the server"
        />
        <Text style={[styles.text, { flex: 1 }]}>
          Keep the text of my resume on the server. The file itself is always deleted.
        </Text>
      </View>
      <Text style={styles.note}>
        The text is sent to an AI model to find your skills. We first try to remove your name,
        email, phone number and address.
      </Text>
      {reading ? (
        <>
          <ActivityIndicator size="large" color={colors.mintDeep} />
          <Text style={styles.text}>Reading your resume…</Text>
        </>
      ) : (
        <Button title="Choose file" onPress={() => void choose()} disabled={action.busy} />
      )}
    </Screen>
  );
}
