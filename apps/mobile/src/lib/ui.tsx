import { type ComponentRef, type ReactNode, useEffect, useRef } from "react";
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

/** The web app's "Hum" colours (apps/web/src/app/tokens.css), as hex for React Native. */
export const colors = {
  paper: "#f6f5ee",
  card: "#fcfbf6",
  ink: "#14171c",
  muted: "#565b62",
  edge: "#cdc5ad",
  accent: "#f6cf1f",
  accentDeep: "#c29d00",
  mint: "#85dc9f",
  mintDeep: "#1f6f45",
  mintWash: "#d5f0da",
  sugar: "#d3e1f0",
  error: "#8f1d16",
  errorWash: "#f6ddd8",
};

/** A scrolling page. `centered` suits short pages such as sign-in. */
export function Screen({
  children,
  centered,
  topOn,
}: {
  children: ReactNode;
  centered?: boolean;
  /** The page scrolls back to the top when this changes. */
  topOn?: string | null;
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => scroll.current?.scrollTo({ y: 0, animated: false }), [topOn]);
  return (
    <SafeAreaView
      style={styles.safe}
      // Screens with a title bar already clear the top edge.
      edges={centered ? ["top", "bottom", "left", "right"] : ["bottom", "left", "right"]}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.safe}>
        <ScrollView
          ref={scroll}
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
      // Card stock: the solid lower edge flattens while pressed.
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        small && styles.small,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, small && styles.smallText]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} {...props} style={styles.input} />;
}

export function ErrorText({ message }: { message: string | null | undefined }) {
  return message ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  ) : null;
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { gap: 16, paddingHorizontal: 20, paddingVertical: 20 },
  centered: { flexGrow: 1, justifyContent: "center" },
  title: { fontSize: 28, fontWeight: "700", letterSpacing: -0.6, color: colors.ink },
  heading: { fontSize: 20, fontWeight: "700", color: colors.ink },
  strong: { fontSize: 16, fontWeight: "700", color: colors.ink },
  text: { fontSize: 16, lineHeight: 24, color: colors.ink },
  note: { fontSize: 14, lineHeight: 20, color: colors.muted },
  error: { fontSize: 16, color: colors.error, backgroundColor: colors.errorWash, borderRadius: 14, padding: 12 },
  success: { fontSize: 16, color: colors.ink, backgroundColor: colors.mintWash, borderRadius: 14, padding: 12 },
  card: { backgroundColor: colors.card, borderRadius: 24, padding: 20, gap: 10, elevation: 2 },
  review: { backgroundColor: colors.sugar },
  takeaway: { backgroundColor: colors.accent },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: colors.muted,
    borderRadius: 14,
    backgroundColor: colors.card,
    minHeight: 52,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colors.ink,
  },
  button: {
    minHeight: 54,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: colors.accent,
    borderBottomWidth: 5,
    borderBottomColor: colors.accentDeep,
  },
  buttonText: { color: colors.ink, fontSize: 16, fontWeight: "700", textAlign: "center" },
  secondary: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.edge,
    borderBottomWidth: 4,
    borderBottomColor: colors.edge,
  },
  small: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, borderRadius: 14 },
  smallText: { fontSize: 14 },
  pressed: { transform: [{ translateY: 3 }], borderBottomWidth: 1 },
  disabled: { opacity: 0.5 },

  // The learning path: a stem with a node per step.
  step: { flexDirection: "row", gap: 12 },
  rail: { width: 36, alignItems: "center" },
  stem: { position: "absolute", top: 0, bottom: -16, width: 5, backgroundColor: colors.mint },
  node: {
    marginTop: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    borderWidth: 3,
    borderColor: colors.mintDeep,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  nodeDone: { backgroundColor: colors.mintDeep },
  nodeNow: { backgroundColor: colors.accent, borderColor: colors.accentDeep },
  nodeKnown: { backgroundColor: colors.edge, borderColor: colors.muted },
  nodeText: { fontSize: 14, fontWeight: "700", color: colors.ink },
  nodeTextDone: { color: colors.card },
  stepBody: { flex: 1 },

  // A quiz answer.
  choice: {
    minHeight: 52,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.edge,
    backgroundColor: colors.card,
  },
  choicePicked: { borderColor: colors.accentDeep, backgroundColor: "#fbeda6" },
  choiceRight: { borderColor: colors.mintDeep, backgroundColor: colors.mintWash },
});
