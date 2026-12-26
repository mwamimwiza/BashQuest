"use client";

import { useEffect, useState } from "react";

interface FeedbackItem {
  id: number;
  text: string;
  createdAt: number;
  teacherName: string | null;
}

function fmt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

/** Personal quest note and teacher feedback, shown inside a quest card. */
export default function QuestNotes({ questId }: { questId: string }) {
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    setNote("");
    setFeedback([]);
    setStatus(null);
    (async () => {
      try {
        const res = await fetch(`/api/notes?questId=${encodeURIComponent(questId)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          notes?: { questId: string; note: string }[];
          feedback?: FeedbackItem[];
        };
        if (cancelled) return;
        setNote(data.notes?.[0]?.note ?? "");
        setFeedback(data.feedback ?? []);
      } catch {
        /* ignore */
      }
      if (!cancelled) setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [questId]);

  const save = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/notes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questId, note }),
      });
      const data = await res.json().catch(() => ({}));
      setStatus(res.ok ? (note.trim() ? "Note saved." : "Note cleared.") : data.error || "Could not save the note.");
    } catch {
      setStatus("Cannot reach the server.");
    }
    setBusy(false);
  };

  return (
    <div className="mt-3 border-t border-edge/70 pt-2.5">
      {feedback.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {feedback.map((f) => (
            <li
              key={f.id}
              className="rounded-md border border-mint-400/20 bg-mint-400/5 px-2.5 py-1.5 text-xs text-slate-300"
            >
              <span className="font-medium text-mint-300">Teacher feedback</span>
              <span className="text-slate-500">
                {" "}
                · {f.teacherName ?? "Teacher"} · {fmt(f.createdAt)}
              </span>
              <p className="mt-0.5 whitespace-pre-line">{f.text}</p>
            </li>
          ))}
        </ul>
      )}
      {loaded && (
        <details className="group">
          <summary className="cursor-pointer list-none text-xs font-medium text-slate-400 hover:text-mint-300">
            <span aria-hidden>📝 </span>
            My note for this quest{note.trim() ? " (saved)" : ""}
          </summary>
          <div className="mt-1.5 flex flex-col gap-1.5">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={2000}
              aria-label="My note for this quest"
              placeholder="Write something you want to remember about this quest…"
              className="thin-scroll w-full resize-y rounded-md border border-edge bg-ink-950 px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 outline-none focus:border-mint-400/60"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={save}
                disabled={busy}
                className="rounded-md border border-edge px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-mint-400/50 hover:text-mint-300 disabled:opacity-60"
              >
                Save note
              </button>
              {status && (
                <span role="status" className="text-[11px] text-slate-500">
                  {status}
                </span>
              )}
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
