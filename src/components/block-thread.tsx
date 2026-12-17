"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconMessageCircle, IconPaperclip, IconSend, IconTrash, IconVideo, IconX } from "@tabler/icons-react";
import type { ThreadMessage } from "@/lib/services/comments";
import { deleteBlockCommentAction, postBlockCommentAction, requestVideoUploadAction } from "@/app/comment-actions";
import { cx } from "./ui";

/** Comments + optional form video under one block. Athlete and coach both write here. */
export function BlockThread({
  blockId,
  messages,
  videoEnabled,
  viewer,
}: {
  blockId: string;
  messages: ThreadMessage[];
  videoEnabled: boolean;
  viewer: "athlete" | "coach";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(messages.length > 0);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = pending || progress != null;

  async function send() {
    setError(null);
    let videoKey: string | null = null;
    if (file) {
      const type = file.type || "video/mp4";
      const up = await requestVideoUploadAction(blockId, type, file.size);
      if (!up.ok) return setError(up.error);
      try {
        await putWithProgress(up.url, file, type, setProgress);
      } catch {
        setProgress(null);
        return setError("The upload failed. Check your connection and try again.");
      }
      setProgress(null);
      videoKey = up.key;
    }
    start(async () => {
      const r = await postBlockCommentAction(blockId, text, videoKey);
      if (!r.ok) return setError(r.error);
      setText("");
      setFile(null);
      router.refresh();
    });
  }

  function remove(id: string) {
    if (!confirm("Delete this comment?")) return;
    start(async () => {
      const r = await deleteBlockCommentAction(id);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 text-sm text-muted hover:text-brand"
      >
        <IconMessageCircle size={16} />
        {viewer === "athlete"
          ? videoEnabled
            ? "Comment or add a form video"
            : "Add a comment for your coach"
          : "Comment on this block"}
      </button>
    );

  return (
    <div className="space-y-2 rounded-xl border border-line p-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted">
          <IconMessageCircle size={14} /> Comments{messages.length > 0 && ` (${messages.length})`}
        </span>
        {messages.length === 0 && (
          <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink" aria-label="Close comments">
            <IconX size={16} />
          </button>
        )}
      </div>

      {messages.length > 0 && (
        <ul className="space-y-2">
          {messages.map((m) => (
            <li key={m.id} className={cx("flex", m.mine ? "justify-end" : "justify-start")}>
              <div
                className={cx(
                  "max-w-[85%] space-y-1.5 rounded-2xl px-3 py-2 text-sm",
                  m.mine ? "rounded-br-md bg-brand/15" : "rounded-bl-md bg-surface-2",
                )}
              >
                <div className="flex items-center gap-2 text-[11px] text-muted">
                  <span className={cx("font-semibold", m.fromCoach ? "text-brand" : "text-ink/80")}>
                    {m.mine ? "You" : m.authorName}
                  </span>
                  <span>{m.at}</span>
                  {m.mine && (
                    <button
                      type="button"
                      onClick={() => remove(m.id)}
                      className="ml-auto text-muted hover:text-bad"
                      aria-label="Delete comment"
                    >
                      <IconTrash size={13} />
                    </button>
                  )}
                </div>
                {m.videoUrl && (
                  <video src={m.videoUrl} controls playsInline preload="metadata" className="max-h-80 w-full rounded-lg bg-black" />
                )}
                {m.videoExpired && (
                  <p className="flex items-center gap-1 text-xs italic text-muted">
                    <IconVideo size={13} /> Form video removed after 30 days
                  </p>
                )}
                {m.body && <p className="whitespace-pre-line">{m.body}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder={viewer === "athlete" ? "Anything about this block? (felt heavy, pain, a question…)" : "Reply…"}
          className="w-full resize-none rounded-xl border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-brand"
          aria-label="Comment"
        />
        {file && (
          <div className="flex items-center gap-2 rounded-lg bg-surface-2 px-2 py-1.5 text-xs">
            <IconVideo size={14} className="shrink-0 text-brand" />
            <span className="truncate">{file.name}</span>
            <span className="shrink-0 text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
            {progress == null && (
              <button type="button" onClick={() => setFile(null)} className="ml-auto text-muted hover:text-ink" aria-label="Remove video">
                <IconX size={14} />
              </button>
            )}
          </div>
        )}
        {progress != null && (
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full bg-brand transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
        {error && <p className="text-xs text-bad">{error}</p>}
        {videoEnabled && file && progress == null && (
          <p className="text-[11px] text-muted">Videos are kept for 30 days, then deleted. Comments stay.</p>
        )}
        <div className="flex items-center gap-2">
          {videoEnabled && (
            <>
              <input
                ref={fileInput}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInput.current?.click()}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-surface-2 px-3 text-xs font-medium text-muted hover:text-ink disabled:opacity-50"
              >
                <IconPaperclip size={15} />
                {viewer === "athlete" ? "Form video (optional)" : "Video"}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={send}
            disabled={busy || (!text.trim() && !file)}
            className="ml-auto flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-semibold text-white disabled:opacity-40"
          >
            <IconSend size={15} />
            {progress != null ? `Uploading ${Math.round(progress * 100)}%` : pending ? "Sending…" : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}

function putWithProgress(url: string, file: File, type: string, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(String(xhr.status))));
    xhr.onerror = () => reject(new Error("network"));
    onProgress(0);
    xhr.send(file);
  });
}
