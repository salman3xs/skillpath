import { generateKeyPairSync } from "node:crypto";
import { describe, expect, test } from "vitest";
import { createFirebaseNotifier } from "./notifier";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const account = {
  project_id: "demo",
  client_email: "bot@demo.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
};

function fakeFetch(sendStatus: number, detail = "") {
  const calls: { url: string; body: string }[] = [];
  const fetchFn = (async (url: string, init: { body: string | URLSearchParams }) => {
    calls.push({ url, body: String(init.body) });
    if (url.includes("oauth2")) {
      return Response.json({ access_token: "abc", expires_in: 3600 });
    }
    return new Response(detail, { status: sendStatus });
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}

describe("Firebase notifier", () => {
  test("signs in once and sends the message", async () => {
    const { calls, fetchFn } = fakeFetch(200);
    const notifier = createFirebaseNotifier(account, fetchFn);
    const message = { title: "Hi", body: "Lesson", url: "http://x/app" };
    expect(await notifier.send("t1", message)).toBe("sent");
    expect(await notifier.send("t2", message)).toBe("sent");
    expect(calls.filter((c) => c.url.includes("oauth2"))).toHaveLength(1);
    const sent = calls.find((c) => c.url.includes("projects/demo"))!;
    expect(JSON.parse(sent.body).message).toMatchObject({
      token: "t1",
      notification: { title: "Hi", body: "Lesson" },
    });
    expect(calls[0]!.body).toContain("grant_type=urn");
  });

  test("tells a dead token from a temporary failure", async () => {
    const message = { title: "a", body: "b", url: "u" };
    const dead = fakeFetch(404, '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}');
    expect(await createFirebaseNotifier(account, dead.fetchFn).send("t", message)).toBe("invalid");
    const down = fakeFetch(503);
    await expect(createFirebaseNotifier(account, down.fetchFn).send("t", message)).rejects.toThrow("503");
  });
});
