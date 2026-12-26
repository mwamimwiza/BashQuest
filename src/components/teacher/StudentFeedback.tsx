"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CHAPTERS } from "@/engine";

interface Props {
  classId: number;
  student: { id: number; name: string };
  chapters: number[];
  onClose: () => void;
}

interface NoteRow {
  questId: string;
  note: string;
  updatedAt: number;
}

interface FeedbackRow {
  id: number;
  questId: string;
  text: string;
  createdAt: number;
  teacherName: string | null;
}

function fmt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

/** Teacher panel: read one student's notes and send feedback on a quest. */
export default function StudentFeedback({ classId, student, chapters, onClose }: Props) {
  const [customQuests, setCustomQuests] = useState<{ id: string; title: string }[]>([]);
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [questId, setQuestId] = useState("general");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const options = useMemo(() => {
    const allowed = new Set(chapters);
    const list: { id: string; label: string }[] = [{ id: "general", label: "General feedback" }];
    for (const ch of CHAPTERS) {
      if (!allowed.has(ch.id)) continue;
      for (const q of ch.quests) list.push({ id: q.id, label: `${q.id} · ${q.title}` });
    }
    for (const q of customQuests) list.push({ id: q.id, label: `Class quest · ${q.title}` });
    return list;
  }, [chapters, customQuests]);

  const labelFor = useCallback(
    (id: string) => options.find((o) => o.id === id)?.label ?? id,
    [options],
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/teacher/feedback?studentId=${student.id}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { notes?: NoteRow[]; feedback?: FeedbackRow[] };
      setNotes(data.notes ?? []);
      setFeedback(data.feedback ?? []);
    } catch {
      /* ignore */
    }
  }, [student.id]);

  useEffect(() => {
    load();
    (async () => {
      try {
        const res = await fetch(`/api/teacher/custom-quests?classId=${classId}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { quests?: { id: string; title: string }[] };
        setCustomQuests(data.quests ?? []);
      } catch {
        /* ignore */
      }
    })();
  }, [load, classId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (text.trim().length < 2) {
      setError("Write a feedback message first.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/teacher/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id, questId, text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || "Could not send the feedback.");
      else {
        setText("");
        setMessage("Feedback sent. The student sees it in the quest card and on the dashboard.");
        await load();
      }
    } catch {
      setError("Cannot reach the server.");
    }
    setBusy(false);
  };

  const inputClass =
    "w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none focus:border-mint-400/60";

  return (
    <div className="mt-4 rounded-lg border border-mint-400/30 bg-ink-850 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-100">
          Notes & feedback — {student.name}
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-slate-400 hover:text-slate-200"
        >
          Close
        </button>
      </div>

      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Student notes
          </h4>
          {notes.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-500">No notes yet.</p>
          ) : (
            <ul className="thin-scroll mt-1.5 max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {notes.map((n) => (
                <li key={n.questId} className="rounded-md border border-edge bg-ink-900 px-2.5 py-2 text-xs">
                  <div className="text-[11px] text-mint-300">{labelFor(n.questId)}</div>
                  <p className="mt-0.5 whitespace-pre-line text-slate-300">{n.note}</p>
                  <div className="mt-0.5 text-[10px] text-slate-600">{fmt(n.updatedAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Feedback given
          </h4>
          {feedback.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-500">No feedback yet.</p>
          ) : (
            <ul className="thin-scroll mt-1.5 max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {feedback.map((f) => (
                <li key={f.id} className="rounded-md border border-edge bg-ink-900 px-2.5 py-2 text-xs">
                  <div className="text-[11px] text-mint-300">{labelFor(f.questId)}</div>
                  <p className="mt-0.5 whitespace-pre-line text-slate-300">{f.text}</p>
                  <div className="mt-0.5 text-[10px] text-slate-600">
                    {f.teacherName ?? "Teacher"} · {fmt(f.createdAt)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <form onSubmit={send} className="mt-3 space-y-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-400">Quest</span>
          <select
            value={questId}
            onChange={(e) => setQuestId(e.target.value)}
            className={inputClass}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-400">Feedback</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="Good use of pipes. Next time add -i to grep for case-insensitive search."
            className={`${inputClass} resize-y`}
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300 disabled:opacity-60"
        >
          Send feedback
        </button>
      </form>
      {message && (
        <p role="status" className="mt-2 text-xs text-emerald-300">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
