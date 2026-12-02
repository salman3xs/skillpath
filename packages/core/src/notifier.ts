/** Notifications through Firebase Cloud Messaging, or the terminal when it is not set up. */
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Notifier } from "@skillpath/plugins";

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

const base64url = (value: string | Buffer) => Buffer.from(value).toString("base64url");

/** Reads the service account from FIREBASE_SERVICE_ACCOUNT (the JSON) or ..._FILE (a path). */
export function readServiceAccount(env: NodeJS.ProcessEnv = process.env): ServiceAccount | null {
  const raw =
    env.FIREBASE_SERVICE_ACCOUNT ||
    (env.FIREBASE_SERVICE_ACCOUNT_FILE ? readFileSync(env.FIREBASE_SERVICE_ACCOUNT_FILE, "utf8") : "");
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Partial<ServiceAccount>;
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error("The Firebase service account needs project_id, client_email and private_key.");
  }
  return parsed as ServiceAccount;
}

export function createFirebaseNotifier(
  account: ServiceAccount,
  fetchFn: typeof fetch = fetch,
  now: () => number = Date.now,
): Notifier {
  let cached: { token: string; expires: number } | null = null;

  async function accessToken() {
    if (cached && cached.expires - 60_000 > now()) return cached.token;
    const issued = Math.floor(now() / 1000);
    const claims = {
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: issued,
      exp: issued + 3600,
    };
    const unsigned = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(JSON.stringify(claims))}`;
    const signature = createSign("RSA-SHA256").update(unsigned).sign(account.private_key);
    const response = await fetchFn("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: `${unsigned}.${base64url(signature)}`,
      }),
    });
    if (!response.ok) throw new Error(`Firebase sign-in failed (${response.status}).`);
    const { access_token, expires_in } = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };
    cached = { token: access_token, expires: now() + expires_in * 1000 };
    return access_token;
  }

  return {
    async send(token, message) {
      const response = await fetchFn(
        `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${await accessToken()}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token,
              notification: { title: message.title, body: message.body },
              data: { url: message.url },
              webpush: { fcm_options: { link: message.url } },
              android: { priority: "HIGH" },
            },
          }),
        },
      );
      if (response.ok) return "sent";
      const detail = await response.text();
      // A token that was never valid, or whose app was removed.
      if (response.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(detail)) return "invalid";
      throw new Error(`Firebase refused the notification (${response.status}).`);
    },
  };
}

/** Prints the notification instead of sending it, so development needs no Firebase project. */
export function createConsoleNotifier(): Notifier {
  return {
    async send(_token, message) {
      console.log(`[notification] ${message.title} — ${message.body} (${message.url})`);
      return "sent";
    },
  };
}

export function createNotifier(env: NodeJS.ProcessEnv = process.env): Notifier {
  const account = readServiceAccount(env);
  return account ? createFirebaseNotifier(account) : createConsoleNotifier();
}
