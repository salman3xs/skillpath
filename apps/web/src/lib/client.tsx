"use client";

import { useRouter } from "next/navigation";
import { type ButtonHTMLAttributes, useEffect } from "react";
import { useFormStatus } from "react-dom";

/** Re-reads the page while the worker is busy. */
export function AutoRefresh({ seconds = 2 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}

/** A submit button that shows its form is being handled. */
export function SubmitButton({
  pending: pendingText,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { pending?: string }) {
  const { pending, data } = useFormStatus();
  // In a form with several buttons, only the pressed one changes its text.
  const pressed = pending && (!props.name || data?.get(props.name) === props.value);
  return (
    <button type="submit" {...props} disabled={pending || props.disabled}>
      {pressed && pendingText ? pendingText : children}
    </button>
  );
}
