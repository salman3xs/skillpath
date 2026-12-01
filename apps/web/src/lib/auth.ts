import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { accounts, getDb, sessions, users, verificationTokens } from "@skillpath/db";
import { plugins } from "@skillpath/distribution";
import NextAuth from "next-auth";
import type { EmailConfig } from "next-auth/providers/email";

// TODO(spec): limit how often a sign-in email can be requested before public launch.
const magicLink: EmailConfig = {
  id: "email",
  type: "email",
  name: "Email",
  maxAge: 15 * 60,
  async sendVerificationRequest({ identifier, url }) {
    await plugins.mailer.send({
      to: identifier,
      subject: "Sign in to SkillPath",
      text: `Sign in to SkillPath:\n${url}\n\nThe link works once and expires in 15 minutes. If you did not ask for it, ignore this email.`,
    });
  },
};

// A function, so that the database is only needed when a request arrives, not during the build.
export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  adapter: DrizzleAdapter(getDb(), {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [magicLink, ...plugins.authProviders],
  pages: { signIn: "/signin", verifyRequest: "/verify", error: "/signin" },
}));
