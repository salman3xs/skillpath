/** The REST API as seen by its clients. The web routes and the mobile app both use these shapes. */
import { z } from "zod";

export const requestCodeBody = z.object({ email: z.string().trim().max(254).pipe(z.email()) });

export const verifyCodeBody = requestCodeBody.extend({ code: z.string().regex(/^\d{6}$/) });

export const user = z.object({ id: z.string(), email: z.string(), name: z.string().nullable() });

export const signedIn = z.object({ token: z.string(), user });

export const apiError = z.object({
  error: z.object({
    code: z.enum([
      "invalid_request",
      "invalid_code",
      "unauthorized",
      "forbidden",
      "not_found",
      "not_ready",
      "rate_limited",
      "server_error",
    ]),
    message: z.string(),
  }),
});

export const level = z.enum(["beginner", "intermediate", "advanced"]);

export const resolveBody = z.object({
  kind: z.enum(["skill", "role"]),
  text: z.string().trim().min(1).max(120),
});

export const skillList = z.object({
  skills: z.array(z.object({ skillId: z.uuid(), level })).max(60),
});

export const targetBody = z.object({ roleId: z.uuid() });

export const pathList = z.object({
  skills: z
    .array(z.object({ skillId: z.uuid(), status: z.enum(["queued", "known", "removed"]) }))
    .max(40),
});

export const decisionsBody = z.object({ accept: z.array(z.uuid()).max(60) });

export const jdBody = z.object({
  targetId: z.uuid(),
  title: z.string().trim().max(120).default(""),
  text: z.string().min(1).max(20_000),
});

export type Level = z.infer<typeof level>;
export type User = z.infer<typeof user>;
export type SignedIn = z.infer<typeof signedIn>;
export type ApiErrorCode = z.infer<typeof apiError>["error"]["code"];

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode | "network",
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function createApiClient(baseUrl: string, fetchFn: typeof fetch = fetch) {
  async function call(
    method: "GET" | "POST",
    path: string,
    { body, token }: { body?: unknown; token?: string } = {},
  ): Promise<unknown> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    if (token) headers.authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl.replace(/\/$/, "")}/api/v1${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError("network", "Cannot reach the server. Check your connection.");
    }

    if (response.status === 204) return undefined;
    const data: unknown = await response.json().catch(() => undefined);
    if (response.ok) return data;

    const parsed = apiError.safeParse(data);
    if (parsed.success) throw new ApiError(parsed.data.error.code, parsed.data.error.message);
    throw new ApiError("server_error", "Something went wrong. Try again.");
  }

  return {
    async requestCode(email: string): Promise<void> {
      await call("POST", "/auth/code", { body: { email } });
    },
    async verifyCode(email: string, code: string): Promise<SignedIn> {
      return signedIn.parse(await call("POST", "/auth/verify", { body: { email, code } }));
    },
    async me(token: string): Promise<User> {
      return user.parse(await call("GET", "/me", { token }));
    },
    async signOut(token: string): Promise<void> {
      await call("POST", "/auth/signout", { token });
    },
  };
}
