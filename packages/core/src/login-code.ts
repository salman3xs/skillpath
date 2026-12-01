/**
 * Sign-in by emailed 6-digit code, used by the mobile app.
 *
 * A short code can be guessed, so three limits apply together: a few attempts per code,
 * a wait between codes, and a daily number of codes per address.
 */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { type Database, loginCodes, users } from "@skillpath/db";
import type { Mailer } from "@skillpath/plugins";
import { and, eq, gt, lt, sql } from "drizzle-orm";

export const CODE_TTL_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const RESEND_WAIT_SECONDS = 60;
export const MAX_CODES_PER_DAY = 10;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const hashCode = (secret: string, email: string, code: string) =>
  createHmac("sha256", secret).update(`${email}:${code}`).digest("hex");

const addSeconds = (date: Date, seconds: number) => new Date(date.getTime() + seconds * 1000);

export async function requestLoginCode(
  deps: { db: Database; mailer: Mailer; secret: string; now?: Date },
  rawEmail: string,
): Promise<"sent" | "rate_limited"> {
  const { db, mailer, secret, now = new Date() } = deps;
  const email = normalizeEmail(rawEmail);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const dayAgo = addSeconds(now, -24 * 60 * 60).toISOString();
  const resendCutoff = addSeconds(now, -RESEND_WAIT_SECONDS).toISOString();
  const windowIsOld = sql`${loginCodes.windowStartedAt} <= ${dayAgo}`;

  const fresh = {
    codeHash: hashCode(secret, email, code),
    expiresAt: addSeconds(now, CODE_TTL_MINUTES * 60),
    attempts: 0,
    sentAt: now,
  };

  // One statement, so that parallel requests cannot get past the limits.
  const accepted = await db
    .insert(loginCodes)
    .values({ email, ...fresh, windowStartedAt: now, sendCount: 1 })
    .onConflictDoUpdate({
      target: loginCodes.email,
      set: {
        ...fresh,
        windowStartedAt: sql`case when ${windowIsOld} then ${now.toISOString()}::timestamptz else ${loginCodes.windowStartedAt} end`,
        sendCount: sql`case when ${windowIsOld} then 1 else ${loginCodes.sendCount} + 1 end`,
      },
      setWhere: sql`${loginCodes.sentAt} <= ${resendCutoff} and (${windowIsOld} or ${loginCodes.sendCount} < ${MAX_CODES_PER_DAY})`,
    })
    .returning({ email: loginCodes.email });

  if (accepted.length === 0) return "rate_limited";

  await mailer.send({
    to: email,
    subject: "Your SkillPath sign-in code",
    text: `Your sign-in code is ${code}\n\nIt works once and expires in ${CODE_TTL_MINUTES} minutes. If you did not ask for it, ignore this email.`,
  });
  return "sent";
}

/** Returns the user when the code is right, otherwise null. */
export async function verifyLoginCode(
  deps: { db: Database; secret: string; now?: Date },
  rawEmail: string,
  code: string,
): Promise<{ id: string; email: string; name: string | null } | null> {
  const { db, secret, now = new Date() } = deps;
  const email = normalizeEmail(rawEmail);

  // Count the attempt before comparing, so that parallel guesses are all counted.
  const [attempt] = await db
    .update(loginCodes)
    .set({ attempts: sql`${loginCodes.attempts} + 1` })
    .where(
      and(
        eq(loginCodes.email, email),
        gt(loginCodes.expiresAt, now),
        lt(loginCodes.attempts, MAX_ATTEMPTS),
      ),
    )
    .returning({ codeHash: loginCodes.codeHash });

  if (!attempt) return null;

  const given = Buffer.from(hashCode(secret, email, code), "hex");
  const expected = Buffer.from(attempt.codeHash, "hex");
  if (!timingSafeEqual(given, expected)) return null;

  // Expire the code. Only one request can do this, so a code works once.
  const used = await db
    .update(loginCodes)
    .set({ expiresAt: now })
    .where(
      and(
        eq(loginCodes.email, email),
        eq(loginCodes.codeHash, attempt.codeHash),
        gt(loginCodes.expiresAt, now),
      ),
    )
    .returning({ email: loginCodes.email });

  if (used.length === 0) return null;

  const [user] = await db
    .insert(users)
    .values({ email, emailVerified: now })
    .onConflictDoUpdate({
      target: users.email,
      set: { emailVerified: sql`coalesce(${users.emailVerified}, excluded.email_verified)` },
    })
    .returning({ id: users.id, email: users.email, name: users.name });

  return user ?? null;
}
