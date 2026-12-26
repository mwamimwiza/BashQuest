"use client";

import { useEffect, useState } from "react";
import { getQuest } from "@/engine";

interface FeedbackItem {
  id: number;
  questId: string;
  text: string;
  createdAt: number;
  teacherName: string | null;
}

function questLabel(questId: string): string {
  if (questId === "general") return "General";
  const q = getQuest(questId);
  if (q) return q.title;
  return "Class quest";
}

function fmt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

/** Teacher feedback list for the signed-in student. */
export default function StudentFeedbackList({ reloadKey = 0 }: { reloadKey?: number }) {
  const [items, setItems] = useState<FeedbackItem[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/notes", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { feedback?: FeedbackItem[] };
        if (!cancelled) setItems(data.feedback ?? []);
      } catch {
        if (!cancelled) setItems([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return (
    <section className="rounded-2xl border border-edge bg-ink-900 p-5 sm:p-6">
      <h2 className="text-base font-semibold text-slate-100">Teacher feedback</h2>
      {items === null ? (
        <p className="mt-2 text-sm text-slate-500">Loading feedback…</p>
      ) : items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">
          No feedback yet. You can write your own notes for a quest in the terminal.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((f) => (
            <li key={f.id} className="rounded-lg border border-edge bg-ink-850 px-3 py-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-slate-500">
                <span className="font-medium text-mint-300">{questLabel(f.questId)}</span>
                <span>
                  {f.teacherName ?? "Teacher"} · {fmt(f.createdAt)}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{f.text}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
