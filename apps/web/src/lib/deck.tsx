"use client";

import { type ReactNode, type TouchEvent, useLayoutEffect, useRef, useState } from "react";

export interface Step {
  /** Stays the same when steps are added or removed, so the reader keeps their place. */
  id: string;
  title: string;
  content: ReactNode;
}

/** A finger has to travel this far sideways to turn the step. */
const SWIPE = 60;

/**
 * Shows one step at a time. All steps stay in the page, only hidden, so that what was
 * typed or picked is still there on coming back.
 */
export function Deck({ name, steps }: { name: string; steps: Step[] }) {
  const [current, setCurrent] = useState(steps[0]?.id);
  const [direction, setDirection] = useState<"next" | "back" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const at = Math.max(
    0,
    steps.findIndex((s) => s.id === current),
  );

  // Saving a form builds the page again, so the place is kept in the tab. A part named in
  // the address, such as #words, wins. Done before painting, so step 1 does not flash up.
  useLayoutEffect(() => {
    const part = document.getElementById(window.location.hash.slice(1));
    const step =
      part?.closest<HTMLElement>("[data-step]")?.dataset.step ?? sessionStorage.getItem(name);
    if (step) setCurrent(step);
  }, [name]);

  function go(to: number) {
    const step = steps[to];
    if (!step) return;
    setDirection(to > at ? "next" : "back");
    setCurrent(step.id);
    sessionStorage.setItem(name, step.id);
    // Leaves no old #part behind to jump back to on reload.
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    // A long step may have been scrolled; the next one starts at its top.
    if (root.current && root.current.getBoundingClientRect().top < 0) {
      root.current.scrollIntoView();
    }
  }

  function swipeStart(event: TouchEvent) {
    const finger = event.touches[0];
    // Dragging inside a text box selects text.
    const typing = (event.target as HTMLElement).closest("input, textarea");
    touch.current = finger && !typing ? { x: finger.clientX, y: finger.clientY } : null;
  }

  function swipeEnd(event: TouchEvent) {
    const start = touch.current;
    const finger = event.changedTouches[0];
    touch.current = null;
    if (!start || !finger) return;
    const dx = finger.clientX - start.x;
    const dy = finger.clientY - start.y;
    if (Math.abs(dx) < SWIPE || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    go(dx < 0 ? at + 1 : at - 1);
  }

  return (
    <div ref={root} className="flex scroll-mt-24 flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="muted" aria-live="polite">
          Step {at + 1} of {steps.length}: {steps[at]?.title}
        </p>
        <div className="meter" aria-hidden="true">
          <i style={{ width: `${((at + 1) / steps.length) * 100}%` }} />
        </div>
      </div>

      <div className="deck" onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
        {steps.map((step, i) => (
          <section
            key={step.id}
            data-step={step.id}
            aria-label={step.title}
            hidden={i !== at}
            className={`deck-step ${direction ? `deck-step--${direction}` : ""}`}
          >
            {step.content}
          </section>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 pb-2">
        <button type="button" className="btn" disabled={at === 0} onClick={() => go(at - 1)}>
          Back
        </button>
        {at < steps.length - 1 && (
          <button type="button" className="btn btn--primary" onClick={() => go(at + 1)}>
            Next
          </button>
        )}
      </div>
    </div>
  );
}
