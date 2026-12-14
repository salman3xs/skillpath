import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { schema } from "@skillpath/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { API_TOKEN_TTL_DAYS, createApiToken, findUserByApiToken, revokeApiToken } from "./api-tokens";
import {
  MAX_ATTEMPTS,
  MAX_CODES_PER_DAY,
  requestLoginCode,
  signInUnverified,
  verifyLoginCode,
} from "./login-code";

const client = new PGlite({ extensions: { vector } });
const db = drizzle(client, { schema });
const secret = "test-secret";
const sent: { to: string; text: string }[] = [];
const mailer = { send: async (email: { to: string; text: string }) => void sent.push(email) };

const start = new Date("2026-01-01T00:00:00Z");
const after = (seconds: number) => new Date(start.getTime() + seconds * 1000);

async function request(email: string, now = start) {
  const result = await requestLoginCode({ db, mailer, secret, now }, email);
  const code = sent.at(-1)?.text.match(/\d{6}/)?.[0] ?? "";
  return { result, code };
}
const verify = (email: string, code: string, now = start) =>
  verifyLoginCode({ db, secret, now }, email, code);
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)),
  });
});

afterAll(async () => {
  await client.close();
});

describe("sign-in codes", () => {
  it("signs in once with the emailed code, ignoring email case", async () => {
    const { result, code } = await request("Asha@Example.com ");
    expect(result).toBe("sent");
    expect(sent.at(-1)?.to).toBe("asha@example.com");

    expect(await verify("asha@example.com", code)).toMatchObject({ email: "asha@example.com" });
    expect(await verify("asha@example.com", code)).toBeNull();
  });

  it("returns the same account on the next sign-in", async () => {
    const first = await request("ravi@example.com");
    const a = await verify("ravi@example.com", first.code);
    const second = await request("ravi@example.com", after(120));
    const b = await verify("ravi@example.com", second.code, after(120));
    expect(b?.id).toBe(a?.id);
  });

  it("rejects an expired code", async () => {
    const { code } = await request("late@example.com");
    expect(await verify("late@example.com", code, after(11 * 60))).toBeNull();
  });

  it("stops accepting a code after too many wrong attempts", async () => {
    const { code } = await request("guess@example.com");
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      expect(await verify("guess@example.com", wrong(code))).toBeNull();
    }
    expect(await verify("guess@example.com", code)).toBeNull();
  });

  it("makes the user wait before sending another code", async () => {
    await request("eager@example.com");
    expect((await request("eager@example.com", after(30))).result).toBe("rate_limited");
    expect((await request("eager@example.com", after(61))).result).toBe("sent");
  });

  it("limits codes per day and resets the next day", async () => {
    for (let i = 0; i < MAX_CODES_PER_DAY; i++) {
      expect((await request("many@example.com", after(i * 61))).result).toBe("sent");
    }
    expect((await request("many@example.com", after(3600))).result).toBe("rate_limited");
    expect((await request("many@example.com", after(25 * 3600))).result).toBe("sent");
  });
});

describe("mobile tokens", () => {
  it("works until revoked or expired, and is stored only as a hash", async () => {
    const { code } = await request("token@example.com");
    const user = await verify("token@example.com", code);
    const token = await createApiToken(db, user!.id, start);

    expect(await findUserByApiToken(db, token, start)).toMatchObject({ id: user!.id });
    expect(await findUserByApiToken(db, "not-a-token", start)).toBeNull();
    expect(
      await findUserByApiToken(db, token, after((API_TOKEN_TTL_DAYS + 1) * 86400)),
    ).toBeNull();

    const stored = await db.select().from(schema.apiTokens);
    expect(stored.map((row) => row.tokenHash)).not.toContain(token);

    await revokeApiToken(db, token);
    expect(await findUserByApiToken(db, token, start)).toBeNull();
  });
});

describe("signing in with verification off", () => {
  const off = { EMAIL_VERIFICATION: "off" };

  it("does nothing unless it is switched off", async () => {
    expect(await signInUnverified({ db, env: {} }, "a@example.com")).toBeNull();
  });

  it("makes one account for an address", async () => {
    const first = await signInUnverified({ db, env: off }, " New@Example.com ");
    const again = await signInUnverified({ db, env: off }, "new@example.com");
    expect(first?.email).toBe("new@example.com");
    expect(again?.id).toBe(first?.id);
  });

  it("still verifies admins on a deployed server", async () => {
    await db.insert(schema.users).values({ email: "boss@example.com", role: "admin" });
    const env = { ...off, NODE_ENV: "production" as const };
    expect(await signInUnverified({ db, env }, "boss@example.com")).toBeNull();
    expect(await signInUnverified({ db, env: off }, "boss@example.com")).not.toBeNull();
  });
});
