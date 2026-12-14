import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { accounts, getDb, sessions, users, verificationTokens } from "@skillpath/db";
import { plugins } from "@skillpath/distribution";
import NextAuth from "next-auth";
import { cookies } from "next/headers";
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

/**
 * Signs a user in without an emailed link. Only for use after `signInUnverified`. The session
 * and cookie are the ones Auth.js itself would make.
 */
export async function startSession(userId: string) {
  const sessionToken = crypto.randomUUID();
  const expires = new Date(Date.now() + 30 * 86_400_000);
  await getDb().insert(sessions).values({ sessionToken, userId, expires });
  const secure = (process.env.AUTH_URL ?? "").startsWith("https:");
  (await cookies()).set(`${secure ? "__Secure-" : ""}authjs.session-token`, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    expires,
  });
}
