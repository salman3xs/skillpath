import { ApiError } from "@skillpath/api-contract";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "./session";

const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Try again.";

/** Signs the user out when the server no longer accepts the token. */
function useExpiry() {
  const { signOut } = useSession();
  return useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.code === "unauthorized") void signOut();
    },
    [signOut],
  );
}

/**
 * Loads something when the screen is shown, and again every few seconds while `waiting` says
 * the server is still working.
 */
export function useLoad<T>(
  load: (token: string) => Promise<T>,
  waiting: (data: T) => boolean = () => false,
) {
  const { token } = useSession();
  const expired = useExpiry();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The latest function, so callers need not memoise it.
  const loader = useRef(load);
  useEffect(() => {
    loader.current = load;
  });

  const reload = useCallback(async () => {
    if (!token) return;
    try {
      setData(await loader.current(token));
      setError(null);
    } catch (caught) {
      expired(caught);
      setError(messageOf(caught));
    }
  }, [token, expired]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const busy = data !== null && waiting(data);
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => void reload(), 3000);
    return () => clearInterval(timer);
  }, [busy, reload]);

  return { data, error, reload, setData };
}

/** Runs something the user asked for, one at a time. */
export function useAction() {
  const { token } = useSession();
  const expired = useExpiry();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const run = useCallback(
    async (action: (token: string) => Promise<void>) => {
      if (!token || running.current) return;
      running.current = true;
      setBusy(true);
      setError(null);
      try {
        await action(token);
      } catch (caught) {
        expired(caught);
        setError(messageOf(caught));
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [token, expired],
  );

  return { busy, error, setError, run };
}
