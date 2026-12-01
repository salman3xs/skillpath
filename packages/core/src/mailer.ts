import type { Mailer } from "@skillpath/plugins";

/** SMTP when configured. Otherwise, in development only, emails are printed in the terminal. */
export function createMailer(
  env: Partial<NodeJS.ProcessEnv> = process.env,
  log: (message: string) => void = console.log,
): Mailer {
  return {
    async send({ to, subject, text }) {
      if (!env.SMTP_URL) {
        // Sign-in links in production logs would let anyone with log access sign in as the user.
        if (env.NODE_ENV === "production") {
          throw new Error("SMTP_URL must be set in production to send email.");
        }
        log(`\nEmail to ${to}: ${subject}\n${text}\n`);
        return;
      }

      const { createTransport } = await import("nodemailer");
      await createTransport(env.SMTP_URL).sendMail({
        to,
        from: env.EMAIL_FROM || "SkillPath <no-reply@localhost>",
        subject,
        text,
      });
    },
  };
}
