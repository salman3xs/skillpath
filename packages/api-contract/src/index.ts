/** The REST API as seen by its clients. The web routes and the mobile app both use these shapes. */
import { z } from "zod";
import {
  checkView,
  type Level,
  lesson,
  lookup,
  mySkills,
  type PathStatus,
  quizResult,
  type Resolution,
  resumeStatus,
  settings,
  targetSummary,
  targetView,
  today,
} from "./learning";

export * from "./learning";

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
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    { body, form, token }: { body?: unknown; form?: FormData; token?: string } = {},
  ): Promise<unknown> {
    const headers: Record<string, string> = {};
    // For a form, fetch sets the content type with its boundary.
    if (body !== undefined) headers["content-type"] = "application/json";
    if (token) headers.authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl.replace(/\/$/, "")}/api/v1${path}`, {
        method,
        headers,
        body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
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

  const id = z.object({ id: z.string() });
  const targets = z.object({ targets: z.array(targetSummary) });
  const roles = z.object({ roles: z.array(z.string()) });
  const at = encodeURIComponent;

  return {
    /** The form holds `file`, and `keepText=true` to keep the text read from it. */
    async uploadResume(token: string, form: FormData) {
      return id.parse(await call("POST", "/resumes", { form, token }));
    },
    async resume(token: string, resumeId: string) {
      return resumeStatus.parse(await call("GET", `/resumes/${at(resumeId)}`, { token }));
    },
    async mySkills(token: string) {
      return mySkills.parse(await call("GET", "/me/skills", { token }));
    },
    async confirmSkills(token: string, skills: { skillId: string; level: Level }[]) {
      await call("PUT", "/me/skills", { body: { skills }, token });
    },
    /** Turns typed text into a skill or role, waiting while the server works it out. */
    async resolve(
      token: string,
      kind: "skill" | "role",
      text: string,
      pause = () => new Promise<void>((done) => setTimeout(done, 1000)),
    ): Promise<Resolution> {
      let state = lookup.parse(await call("POST", "/resolve", { body: { kind, text }, token }));
      for (let tries = 0; state.status === "pending" && tries < 30; tries++) {
        await pause();
        state = lookup.parse(await call("GET", `/resolve/${at(state.id)}`, { token }));
      }
      if (state.status === "done") return state.result;
      throw new ApiError("server_error", "Looking that up did not finish. Try again.");
    },
    async suggestions(token: string) {
      return roles.parse(await call("GET", "/suggestions", { token })).roles;
    },
    async targets(token: string) {
      return targets.parse(await call("GET", "/targets", { token })).targets;
    },
    async createTarget(token: string, roleId: string) {
      return id.parse(await call("POST", "/targets", { body: { roleId }, token }));
    },
    async removeTarget(token: string, targetId: string) {
      await call("DELETE", `/targets/${at(targetId)}`, { token });
    },
    async targetPath(token: string, targetId: string) {
      return targetView.parse(await call("GET", `/targets/${at(targetId)}/skills`, { token }));
    },
    async savePath(
      token: string,
      targetId: string,
      skills: { skillId: string; status: Exclude<PathStatus, "learning" | "done"> }[],
    ) {
      return targetView.parse(
        await call("PUT", `/targets/${at(targetId)}/skills`, { body: { skills }, token }),
      );
    },
    async confirmTarget(token: string, targetId: string) {
      await call("POST", `/targets/${at(targetId)}/confirm`, { token });
    },
    async retryResearch(token: string, targetId: string) {
      await call("POST", `/targets/${at(targetId)}/research`, { token });
    },
    async startCheck(token: string, targetId: string) {
      return id.parse(await call("POST", `/targets/${at(targetId)}/check`, { token }));
    },
    async check(token: string, checkId: string) {
      return checkView.parse(await call("GET", `/checks/${at(checkId)}`, { token }));
    },
    async decideCheck(token: string, checkId: string, accept: string[]) {
      await call("POST", `/checks/${at(checkId)}/decisions`, { body: { accept }, token });
    },
    async today(token: string) {
      return today.parse(await call("GET", "/path", { token }));
    },
    async settings(token: string) {
      return settings.parse(await call("GET", "/me/settings", { token }));
    },
    async saveSettings(
      token: string,
      change: { notifyTime?: string; timezone?: string; paused?: boolean; weeklyGoal?: number },
    ) {
      await call("PUT", "/me/settings", { body: change, token });
    },
    async registerDevice(token: string, deviceToken: string) {
      await call("POST", "/push/subscribe", {
        body: { token: deviceToken, platform: "android" },
        token,
      });
    },
    async lesson(token: string, itemId: string) {
      return lesson.parse(await call("GET", `/path/items/${at(itemId)}/lesson`, { token }));
    },
    async submitQuiz(token: string, itemId: string, answers: Record<string, number>) {
      return quizResult.parse(
        await call("POST", `/path/items/${at(itemId)}/quiz`, { body: { answers }, token }),
      );
    },
    async markTried(token: string, itemId: string, tried: boolean) {
      await call("POST", `/path/items/${at(itemId)}/tried`, { body: { tried }, token });
    },
    /** An example for the learner's job, or feedback on their own words. */
    async coach(token: string, itemId: string, kind: "job" | "own_words", text: string) {
      await call("POST", `/path/items/${at(itemId)}/coach`, { body: { kind, text }, token });
    },
    async rateLesson(token: string, itemId: string, change: { helpful?: boolean; report?: string }) {
      await call("POST", `/path/items/${at(itemId)}/feedback`, { body: change, token });
    },
    async completeItem(token: string, itemId: string) {
      await call("POST", `/path/items/${at(itemId)}/complete`, { token });
    },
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
