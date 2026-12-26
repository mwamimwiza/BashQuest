"use client";

import { useCallback, useEffect, useState } from "react";

interface Assignment {
  id: number;
  title: string;
  instructions: string;
  dueAt: number;
  doneCount: number;
  overdue: boolean;
}

function fmt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

/** Teacher panel: create and delete assignments for a class. */
export default function ClassAssignments({
  classId,
  onChanged,
}: {
  classId: number;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<Assignment[]>([]);
  const [total, setTotal] = useState(0);
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [due, setDue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/teacher/assignments?classId=${classId}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { assignments?: Assignment[]; totalStudents?: number };
      setItems(data.assignments ?? []);
      setTotal(data.totalStudents ?? 0);
    } catch {
      /* ignore */
    }
  }, [classId]);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const dueAt = due ? new Date(due).getTime() : NaN;
    if (title.trim().length < 2) {
      setError("Enter an assignment title.");
      return;
    }
    if (!Number.isFinite(dueAt)) {
      setError("Choose a due date and time.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/teacher/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId, title, instructions, dueAt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not create the assignment.");
      } else {
        setTitle("");
        setInstructions("");
        setDue("");
        await load();
        onChanged();
      }
    } catch {
      setError("Cannot reach the server.");
    }
    setBusy(false);
  };

  const remove = async (id: number, name: string) => {
    if (!window.confirm(`Delete assignment "${name}"?`)) return;
    setError(null);
    const res = await fetch(`/api/teacher/assignments?id=${id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error || "Could not delete the assignment.");
    await load();
    onChanged();
  };

  const inputClass =
    "w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none focus:border-mint-400/60";

  return (
    <div className="mt-5 rounded-lg border border-edge/70 bg-ink-850 p-4">
      <h3 className="text-sm font-semibold text-slate-100">Assignments</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Students see these in their to-do list. They mark an assignment done themselves.
      </p>
      {items.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {items.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-edge bg-ink-900 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-medium text-slate-200">{a.title}</div>
                <div className="text-slate-500">
                  Due {fmt(a.dueAt)}
                  {a.overdue ? " · overdue" : ""} · {a.doneCount}/{total} students done
                </div>
                {a.instructions && (
                  <div className="mt-0.5 whitespace-pre-line text-slate-400">{a.instructions}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => remove(a.id, a.title)}
                className="rounded border border-edge px-2 py-1 text-[11px] text-slate-400 hover:border-red-400/40 hover:text-red-300"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-slate-500">No assignments yet.</p>
      )}

      <form onSubmit={create} className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-400">Title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            placeholder="Practice pipes — Chapter 7"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-400">Due date and time</span>
          <input
            type="datetime-local"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-400">
            Instructions (optional)
          </span>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="Complete quests 7-1 to 7-3 and write your note."
            className={`${inputClass} resize-y`}
          />
        </label>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300 disabled:opacity-60"
          >
            Add assignment
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
