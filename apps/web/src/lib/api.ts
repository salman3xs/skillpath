import type { ApiErrorCode } from "@skillpath/api-contract";
import { findUserByApiToken, UserError } from "@skillpath/core";
import { getDb, users } from "@skillpath/db";
import { AdminError } from "@skillpath/research";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { auth } from "./auth";

const statuses: Record<ApiErrorCode, number> = {
  invalid_request: 400,
  invalid_code: 401,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  not_ready: 409,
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

/** Returns null for signed-out visitors and for users who are not admins. */
export async function isAdmin(userId: string): Promise<boolean> {
  const [row] = await getDb().select({ role: users.role }).from(users).where(eq(users.id, userId));
  return row?.role === "admin";
}

type Context<P> = { params: Promise<P> };

/** A route that needs a signed-in user. Domain errors become API errors. */
export function userRoute<P = Record<string, never>>(
  handler: (input: {
    request: Request;
    user: { id: string; email: string };
    params: P;
  }) => Promise<unknown>,
  options: { admin?: boolean } = {},
) {
  return async (request: Request, context: Context<P>) => {
    const user = await getApiUser(request);
    if (!user) return errorResponse("unauthorized", "Sign in to continue.");
    if (options.admin && !(await isAdmin(user.id))) {
      return errorResponse("forbidden", "This is for admins only.");
    }
    try {
      const result = await handler({ request, user, params: await context.params });
      if (result instanceof Response) return result;
      return result === undefined
        ? new Response(null, { status: 204 })
        : Response.json(result, { headers: { "cache-control": "no-store" } });
    } catch (error) {
      if (error instanceof UserError) return errorResponse(error.code, error.message);
      if (error instanceof AdminError) return errorResponse("invalid_request", error.message);
      console.error(error);
      return errorResponse("server_error", "Something went wrong. Try again.");
    }
  };
}

/** The validated body of a request, or a clear error. */
export async function requireBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const body = await readBody(request, schema);
  if (body === null) throw new UserError("invalid_request", "Check the details you sent.");
  return body;
}

export function requireSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set.");
  return secret;
}
