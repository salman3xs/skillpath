import type { Provider } from "@auth/core/providers";
import { requestCodeBody } from "@skillpath/api-contract";
import { emailVerificationOn, signInUnverified } from "@skillpath/core";
import { getDb } from "@skillpath/db";
import { plugins } from "@skillpath/distribution";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, startSession } from "@/lib/auth";

async function requestLink(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/signin?error=email");

  if (!emailVerificationOn()) {
    const valid = requestCodeBody.safeParse({ email });
    if (!valid.success) redirect("/signin?error=email");
    const user = await signInUnverified({ db: getDb() }, valid.data.email);
    if (user) {
      await startSession(user.id);
      redirect("/app");
    }
  }

  try {
    await signIn("email", { email, redirectTo: "/app" });
  } catch (error) {
    // signIn also throws to perform its redirect, which must pass through.
    if (error instanceof AuthError) redirect(`/signin?error=${error.type}`);
    throw error;
  }
}

async function useProvider(formData: FormData) {
  "use server";
  const id = String(formData.get("provider"));
  if (!plugins.authProviders.some((p) => providerInfo(p).id === id)) redirect("/signin");
  await signIn(id, { redirectTo: "/app" });
}

/** Auth.js providers come either as an object or as a function returning one. */
function providerInfo(provider: Provider): { id: string; name: string } {
  return typeof provider === "function" ? provider() : provider;
}

const messages: Record<string, string> = {
  Verification: "That link has expired or was already used. Request a new one.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <>
      <h1 className="title">Sign in</h1>
      {error && (
        <p role="alert" className="note note--error">
          {messages[error] ?? "We could not sign you in. Check your email address and try again."}
        </p>
      )}
      <form action={requestLink} className="card flex flex-col gap-4">
        <label htmlFor="email" className="font-semibold">
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="field"
        />
        <button type="submit" className="btn btn--primary btn--block">
          {emailVerificationOn() ? "Email me a sign-in link" : "Sign in"}
        </button>
      </form>
      {plugins.authProviders.map(providerInfo).map((provider) => (
        <form key={provider.id} action={useProvider}>
          <input type="hidden" name="provider" value={provider.id} />
          <button type="submit" className="btn btn--block">
            Continue with {provider.name}
          </button>
        </form>
      ))}
    </>
  );
}
