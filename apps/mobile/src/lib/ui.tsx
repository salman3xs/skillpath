import { type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** A scrolling page. `centered` suits short pages such as sign-in. */
export function Screen({ children, centered }: { children: ReactNode; centered?: boolean }) {
  return (
    <SafeAreaView
      style={styles.safe}
      // Screens with a title bar already clear the top edge.
      edges={centered ? ["top", "bottom", "left", "right"] : ["bottom", "left", "right"]}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.safe}>
        <ScrollView
          contentContainerStyle={[styles.content, centered && styles.centered]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Button({
  title,
  onPress,
  disabled,
  secondary,
  small,
  label,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  small?: boolean;
  /** Read aloud instead of the title, when the title alone is not clear. */
  label?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        secondary && styles.secondary,
        small && styles.small,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          secondary && styles.secondaryText,
          small && styles.smallText,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor="#94a3b8" {...props} style={styles.input} />;
}

export function ErrorText({ message }: { message: string | null | undefined }) {
  return message ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  ) : null;
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#ffffff" },
  content: { gap: 16, paddingHorizontal: 20, paddingVertical: 20 },
  centered: { flexGrow: 1, justifyContent: "center" },
  title: { fontSize: 28, fontWeight: "600", color: "#0f172a" },
  heading: { fontSize: 20, fontWeight: "600", color: "#0f172a" },
  strong: { fontSize: 16, fontWeight: "600", color: "#0f172a" },
  text: { fontSize: 16, color: "#475569" },
  note: { fontSize: 14, color: "#64748b" },
  error: { fontSize: 16, color: "#991b1b" },
  success: { fontSize: 16, color: "#166534" },
  card: { borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 12, padding: 14, gap: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: "#0f172a",
  },
  button: {
    backgroundColor: "#0f172a",
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  buttonText: { color: "#ffffff", fontSize: 16, fontWeight: "500" },
  secondary: { backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#cbd5e1" },
  secondaryText: { color: "#0f172a" },
  small: { paddingVertical: 8, paddingHorizontal: 12 },
  smallText: { fontSize: 14 },
  disabled: { opacity: 0.5 },
});
