import type { Provider } from "@auth/core/providers";
import { plugins } from "@skillpath/distribution";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/lib/auth";

async function requestLink(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/signin?error=email");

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
      <h1 className="text-2xl font-semibold">Sign in</h1>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
          {messages[error] ?? "We could not sign you in. Check your email address and try again."}
        </p>
      )}
      <form action={requestLink} className="flex flex-col gap-3">
        <label htmlFor="email" className="text-sm font-medium">
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="rounded-lg border border-slate-300 px-4 py-3"
        />
        <button type="submit" className="rounded-lg bg-slate-900 px-4 py-3 text-white">
          Email me a sign-in link
        </button>
      </form>
      {plugins.authProviders.map(providerInfo).map((provider) => (
        <form key={provider.id} action={useProvider}>
          <input type="hidden" name="provider" value={provider.id} />
          <button type="submit" className="w-full rounded-lg border border-slate-300 px-4 py-3">
            Continue with {provider.name}
          </button>
        </form>
      ))}
    </>
  );
}
