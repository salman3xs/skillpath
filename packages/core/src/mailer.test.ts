import { describe, expect, it, vi } from "vitest";
import { createMailer } from "./mailer";

const email = { to: "learner@example.com", subject: "Sign in", text: "http://localhost:3000/link" };

describe("default mailer", () => {
  it("prints email in development when no mail server is configured", async () => {
    const log = vi.fn();
    await createMailer({ NODE_ENV: "development" }, log).send(email);
    expect(log).toHaveBeenCalledWith(expect.stringContaining(email.text));
  });

  it("refuses to print email in production", async () => {
    const log = vi.fn();
    await expect(createMailer({ NODE_ENV: "production" }, log).send(email)).rejects.toThrow(
      "SMTP_URL",
    );
    expect(log).not.toHaveBeenCalled();
  });
});
