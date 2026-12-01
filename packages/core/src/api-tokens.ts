/** Bearer tokens for the mobile app. Only a hash is stored, so the table cannot be replayed. */
import { createHash, randomBytes } from "node:crypto";
import { apiTokens, type Database, users } from "@skillpath/db";
import { and, eq, gt } from "drizzle-orm";

export const API_TOKEN_TTL_DAYS = 90;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createApiToken(db: Database, userId: string, now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  await db.insert(apiTokens).values({
    tokenHash: hashToken(token),
    userId,
    expiresAt: new Date(now.getTime() + API_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
  });
  return token;
}

export async function findUserByApiToken(db: Database, token: string, now = new Date()) {
  const [row] = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .where(and(eq(apiTokens.tokenHash, hashToken(token)), gt(apiTokens.expiresAt, now)));
  return row ?? null;
}

export async function revokeApiToken(db: Database, token: string) {
  await db.delete(apiTokens).where(eq(apiTokens.tokenHash, hashToken(token)));
}
