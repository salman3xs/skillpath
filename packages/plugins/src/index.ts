/**
 * Everything a distribution can replace or extend. Core ships a default for each entry.
 * Add an interface here when a milestone needs it. Core code never asks which distribution it runs in.
 */
import type { Provider } from "@auth/core/providers";

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(email: Email): Promise<void>;
}

export interface Plugins {
  mailer: Mailer;
  /** Web sign-in providers offered in addition to the emailed link. */
  authProviders: Provider[];
}
