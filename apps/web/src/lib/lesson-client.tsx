"use client";

import { useEffect, useState } from "react";

/** Reads the lesson aloud with the browser's own voice. */
export function Listen({ text }: { text: string }) {
  const [playing, setPlaying] = useState(false);
  // Leaving the page stops the voice.
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  function toggle() {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    if (playing) return setPlaying(false);
    // Long texts are cut off by some browsers, so each paragraph is queued on its own.
    const parts = text.split(/\n+/).filter(Boolean);
    parts.forEach((part, i) => {
      const speech = new SpeechSynthesisUtterance(part);
      if (i === parts.length - 1) speech.onend = () => setPlaying(false);
      window.speechSynthesis.speak(speech);
    });
    setPlaying(true);
  }

  return (
    <button type="button" className="btn btn--small self-start" onClick={toggle} aria-pressed={playing}>
      {playing ? "Stop listening" : "Listen to this lesson"}
    </button>
  );
}

export function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn--small self-start"
      onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
    >
      {copied ? "Copied" : "Copy prompt"}
    </button>
  );
}

/** Share links for the common networks, plus the phone's own share sheet where there is one. */
export function Share({ url, text, label }: { url: string; text: string; label: string }) {
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === "function"), []);

  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  const links = [
    ["WhatsApp", `https://wa.me/?text=${t}%20${u}`],
    ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
    ["X", `https://twitter.com/intent/tweet?text=${t}&url=${u}`],
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`],
  ] as const;

  return (
    <details>
      <summary className="btn btn--small list-none">{label}</summary>
      <div className="mt-4 flex flex-wrap gap-3 pb-1">
        {canShare && (
          <button
            type="button"
            className="btn btn--small"
            // Closing the sheet without sharing is not an error.
            onClick={() => void navigator.share({ title: text, text, url }).catch(() => {})}
          >
            Share from this device
          </button>
        )}
        {links.map(([name, href]) => (
          <a key={name} href={href} target="_blank" rel="noopener noreferrer" className="btn btn--small">
            {name}
          </a>
        ))}
        <button
          type="button"
          className="btn btn--small"
          onClick={() => void navigator.clipboard.writeText(`${text} ${url}`).then(() => setCopied(true))}
        >
          {copied ? "Link copied" : "Copy link"}
        </button>
      </div>
    </details>
  );
}
