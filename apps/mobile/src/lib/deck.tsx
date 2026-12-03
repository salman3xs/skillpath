import { type ReactNode } from "react";
import { PanResponder, Text, View } from "react-native";
import { Button, colors, styles } from "./ui";

export interface Step {
  /** Stays the same when steps are added or removed, so the reader keeps their place. */
  id: string;
  title: string;
  content: ReactNode;
}

/** A finger has to travel this far sideways to turn the step. */
const SWIPE = 60;

/**
 * Shows one step at a time, turned by swiping or by the buttons. All steps stay mounted, only
 * hidden, so that what was typed or picked is still there on coming back.
 */
export function Deck({
  steps,
  current,
  onChange,
}: {
  steps: Step[];
  current: string | null;
  onChange: (id: string) => void;
}) {
  const at = Math.max(
    0,
    steps.findIndex((s) => s.id === current),
  );
  const go = (to: number) => {
    const step = steps[to];
    if (step) onChange(step.id);
  };

  const pan = PanResponder.create({
    // Only a clearly sideways drag is taken; up and down still scrolls.
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dx) > 20 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) >= SWIPE) go(g.dx < 0 ? at + 1 : at - 1);
    },
  });

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 8 }}>
        <Text style={styles.note} accessibilityLiveRegion="polite">
          Step {at + 1} of {steps.length}: {steps[at]?.title}
        </Text>
        <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.edge }}>
          <View
            style={{
              width: `${((at + 1) / steps.length) * 100}%`,
              height: 10,
              borderRadius: 5,
              backgroundColor: colors.mintDeep,
            }}
          />
        </View>
      </View>

      <View {...pan.panHandlers} style={{ minHeight: 320 }}>
        {steps.map((step, i) => (
          <View key={step.id} style={{ gap: 16, display: i === at ? "flex" : "none" }}>
            {step.content}
          </View>
        ))}
      </View>

      <View style={[styles.row, { justifyContent: "space-between" }]}>
        <Button secondary title="Back" disabled={at === 0} onPress={() => go(at - 1)} />
        {at < steps.length - 1 && <Button title="Next" onPress={() => go(at + 1)} />}
      </View>
    </View>
  );
}
