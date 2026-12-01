import type { ApiErrorCode } from "@skillpath/api-contract";
import { findUserByApiToken } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import type { z } from "zod";
import { auth } from "./auth";

const statuses: Record<ApiErrorCode, number> = {
  invalid_request: 400,
  invalid_code: 401,
  unauthorized: 401,
  rate_limited: 429,
  server_error: 500,
};

export function errorResponse(code: ApiErrorCode, message: string) {
  return Response.json({ error: { code, message } }, { status: statuses[code] });
}

/** Returns the validated JSON body, or null when it is missing or wrong. */
export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | null> {
  const result = schema.safeParse(await request.json().catch(() => null));
  return result.success ? result.data : null;
}

export function bearerToken(request: Request): string | null {
  return request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1] ?? null;
}

/** The mobile app sends a bearer token. The web app relies on its sign-in cookie. */
export async function getApiUser(request: Request) {
  if (request.headers.has("authorization")) {
    const token = bearerToken(request);
    return token ? findUserByApiToken(getDb(), token) : null;
  }
  const user = (await auth())?.user;
  return user?.id && user.email
    ? { id: user.id, email: user.email, name: user.name ?? null }
    : null;
}

export function requireSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set.");
  return secret;
}
