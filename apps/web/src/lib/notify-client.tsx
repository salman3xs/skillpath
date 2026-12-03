"use client";

import { useState } from "react";
import { quietButton } from "./ui";

/** Asks this browser for permission and saves its Firebase token. */
export function EnableNotifications({
  config,
  vapidKey,
}: {
  config: string | null;
  vapidKey: string | null;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!config || !vapidKey) {
    return (
      <p className="muted">
        Browser reminders are not set up on this server. The Firebase settings are missing.
      </p>
    );
  }

  async function enable() {
    setBusy(true);
    setMessage(null);
    try {
      if (!("serviceWorker" in navigator) || !("Notification" in window)) {
        throw new Error("This browser cannot show notifications.");
      }
      if ((await Notification.requestPermission()) !== "granted") {
        throw new Error("Notifications are blocked. Allow them in the browser's site settings.");
      }
      const registration = await navigator.serviceWorker.register(
        `/firebase-messaging-sw.js?config=${encodeURIComponent(config as string)}`,
      );
      const { initializeApp, getApps } = await import("firebase/app");
      const { getMessaging, getToken } = await import("firebase/messaging");
      const app = getApps()[0] ?? initializeApp(JSON.parse(config as string));
      const token = await getToken(getMessaging(app), {
        vapidKey: vapidKey as string,
        serviceWorkerRegistration: registration,
      });
      const response = await fetch("/api/v1/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, platform: "web" }),
      });
      if (!response.ok) throw new Error("The server did not save this browser. Try again.");
      setMessage("Done. This browser will get your daily reminder.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not turn on notifications.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" onClick={enable} disabled={busy} className={quietButton}>
        {busy ? "Turning on…" : "Turn on reminders in this browser"}
      </button>
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  );
}
