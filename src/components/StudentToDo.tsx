"use client";

import { useCallback, useEffect, useState } from "react";

interface Assignment {
  id: number;
  title: string;
  instructions: string;
  dueAt: number;
  done: boolean;
  doneAt: number | null;
  overdue: boolean;
}

function fmt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

/** Student to-do list: assignments of the active class with due dates. */
export default function StudentToDo({ reloadKey = 0 }: { reloadKey?: number }) {
  const [items, setItems] = useState<Assignment[] | null>(null);
  const [className, setClassName] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/assignments", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        assignments?: Assignment[];
        className?: string | null;
      };
      setItems(data.assignments ?? []);
      setClassName(data.className ?? null);
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const toggle = async (a: Assignment) => {
    setBusyId(a.id);
    setError(null);
    try {
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, done: !a.done }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not update the assignment.");
      }
      await load();
    } catch {
      setError("Cannot reach the server.");
    }
    setBusyId(null);
  };

  const pending = items?.filter((a) => !a.done).length ?? 0;

  return (
    <section className="rounded-2xl border border-edge bg-ink-900 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-100">To-do list</h2>
        {items !== null && items.length > 0 && (
          <span className="text-xs text-slate-500">
            {pending} to do · {items.length - pending} done
            {className ? ` · ${className}` : ""}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-300">
          {error}
        </p>
      )}
      {items === null ? (
        <p className="mt-2 text-sm text-slate-500">Loading assignments…</p>
      ) : items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">
          No assignments yet. Your teacher can add them to your class.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((a) => (
            <li
              key={a.id}
              className={`rounded-lg border px-3 py-2.5 ${
                a.done
                  ? "border-edge/70 bg-ink-850/60"
                  : a.overdue
                    ? "border-red-400/30 bg-red-400/5"
                    : "border-edge bg-ink-850"
              }`}
            >
              <div className="flex flex-wrap items-start gap-3">
                <button
                  type="button"
                  onClick={() => toggle(a)}
                  disabled={busyId === a.id}
                  aria-pressed={a.done}
                  aria-label={a.done ? `Mark ${a.title} as not done` : `Mark ${a.title} as done`}
                  className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] leading-none disabled:opacity-50 ${
                    a.done
                      ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-300"
                      : "border-slate-600 text-transparent hover:border-mint-400"
                  }`}
                >
                  ✓
                </button>
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-sm font-medium ${
                      a.done ? "text-slate-500 line-through" : "text-slate-100"
                    }`}
                  >
                    {a.title}
                  </div>
                  {a.instructions && (
                    <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-slate-400">
                      {a.instructions}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px]">
                    <span className={a.overdue ? "text-red-300" : "text-slate-500"}>
                      Due {fmt(a.dueAt)}
                    </span>
                    {a.done && a.doneAt && (
                      <span className="text-emerald-300">Done {fmt(a.doneAt)}</span>
                    )}
                    {a.overdue && <span className="text-red-300">Overdue</span>}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
