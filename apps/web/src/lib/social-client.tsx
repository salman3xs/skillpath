"use client";

import { useEffect, useState } from "react";

/**
 * Shows the generated picture, with ways to share or save it. It is fetched once, ahead of
 * any tap: browsers only open the share sheet straight from one.
 */
export function SocialPicture({
  src,
  name,
  caption,
  alt,
  width,
  height,
}: {
  src: string;
  name: string;
  caption: string;
  alt: string;
  width: number;
  height: number;
}) {
  const [picture, setPicture] = useState<{ file: File; url: string } | null>(null);
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let current = true;
    let url = "";
    setPicture(null);
    setFailed("");
    setCopied(false);
    fetch(src)
      .then(async (reply) => {
        const type = reply.headers.get("content-type") ?? "";
        if (!reply.ok || !type.startsWith("image/")) {
          const said = type.startsWith("text/plain") ? await reply.text() : "";
          throw new Error(`${reply.status} ${said}`.trim().slice(0, 300));
        }
        const blob = await reply.blob();
        if (!current) return;
        url = URL.createObjectURL(blob);
        setPicture({ file: new File([blob], name, { type: "image/png" }), url });
      })
      .catch((error: Error) => current && setFailed(error.message));
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, name, attempt]);

  const file = picture?.file;
  const canShare = file && navigator.canShare?.({ files: [file] });

  return (
    <div className="flex flex-col gap-3">
      {failed && (
        <div role="alert" className="note note--error flex flex-col items-start gap-2">
          <p>The picture could not be made: {failed}</p>
          <button type="button" className="btn btn--small" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )}
      {picture ? (
        <img
          src={picture.url}
          width={width}
          height={height}
          alt={alt}
          className="card h-auto w-full max-w-[420px] self-center !p-0"
        />
      ) : (
        !failed && <p className="muted self-center">Drawing the picture…</p>
      )}
      <div className="flex flex-wrap items-center gap-3 pb-1">
        {canShare && (
          <button
            type="button"
            className="btn btn--small btn--primary"
            // Closing the sheet without sharing is not an error.
            onClick={() => void navigator.share({ files: [file], text: caption }).catch(() => {})}
          >
            Share
          </button>
        )}
        {picture && (
          <a href={picture.url} download={name} className="btn btn--small">
            Download picture
          </a>
        )}
        <button
          type="button"
          className="btn btn--small"
          onClick={() => void navigator.clipboard.writeText(caption).then(() => setCopied(true))}
        >
          {copied ? "Copied" : "Copy caption"}
        </button>
      </div>
    </div>
  );
}
