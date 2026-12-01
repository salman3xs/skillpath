import { ApiError, type SignedIn, type User } from "@skillpath/api-contract";
import * as SecureStore from "expo-secure-store";
import { createContext, type ReactNode, use, useCallback, useEffect, useState } from "react";
import { api } from "./api";

const TOKEN_KEY = "skillpath.token";

type State =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "offline"; message: string }
  | { status: "signed-in"; user: User };

interface Session {
  state: State;
  /** The bearer token, while signed in. */
  token: string | null;
  signIn(result: SignedIn): Promise<void>;
  signOut(): Promise<void>;
  retry(): void;
}

const SessionContext = createContext<Session | null>(null);

async function restore(): Promise<State> {
  try {
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!token) return { status: "signed-out" };
    return { status: "signed-in", user: await api.me(token) };
  } catch (error) {
    if (error instanceof ApiError && error.code === "unauthorized") {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      return { status: "signed-out" };
    }
    // Keep the token: being offline must not sign the user out.
    return {
      status: "offline",
      message: error instanceof ApiError ? error.message : "Something went wrong.",
    };
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [token, setToken] = useState<string | null>(null);

  const load = useCallback(async () => {
    const next = await restore();
    setToken(next.status === "signed-in" ? await SecureStore.getItemAsync(TOKEN_KEY) : null);
    setState(next);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    void load();
  }, [load]);

  const signIn = useCallback(async ({ token, user }: SignedIn) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    setToken(token);
    setState({ status: "signed-in", user });
  }, []);

  const signOut = useCallback(async () => {
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null);
    setState({ status: "signed-out" });
    // Best effort: the device is signed out even if the server cannot be reached.
    if (token) await api.signOut(token).catch(() => {});
  }, []);

  return <SessionContext value={{ state, token, signIn, signOut, retry }}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = use(SessionContext);
  if (!session) throw new Error("useSession needs a SessionProvider above it.");
  return session;
}
