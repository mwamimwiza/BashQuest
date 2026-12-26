"use client";

import { useEffect, useState } from "react";

interface Teacher {
  id: number;
  name: string;
  email: string;
}

interface Props {
  classId: number;
  owner: { id: number; name: string; email: string };
  coTeachers: Teacher[];
  isOwner: boolean;
  onChanged: () => void;
}

/** Owner tools: add/remove co-teachers and move the class to another teacher. */
export default function ClassSharing({ classId, owner, coTeachers, isOwner, onChanged }: Props) {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [addEmail, setAddEmail] = useState("");
  const [moveEmail, setMoveEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/teacher/teachers", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { teachers?: Teacher[] };
        if (!cancelled) setTeachers(data.teachers ?? []);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const others = teachers.filter(
    (t) => t.id !== owner.id && !coTeachers.some((c) => c.id === t.id),
  );

  const addCoTeacher = async () => {
    setError(null);
    setMessage(null);
    if (!addEmail) {
      setError("Choose a teacher first.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/teacher/co-teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId, email: addEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || "Could not add the co-teacher.");
      else {
        setMessage(`${addEmail} is now a co-teacher.`);
        setAddEmail("");
        onChanged();
      }
    } catch {
      setError("Cannot reach the server.");
    }
    setBusy(false);
  };

  const removeCoTeacher = async (t: Teacher) => {
    if (!window.confirm(`Remove ${t.name} as a co-teacher?`)) return;
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/teacher/co-teachers?classId=${classId}&userId=${t.id}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error || "Could not remove the co-teacher.");
    else onChanged();
  };

  const moveClass = async () => {
    setError(null);
    setMessage(null);
    if (!moveEmail) {
      setError("Choose the teacher who gets the class.");
      return;
    }
    if (
      !window.confirm(
        `Move this class to ${moveEmail}? You will stop being the owner. Add yourself as a co-teacher first if you still need access.`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/teacher/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId, email: moveEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || "Could not move the class.");
      else {
        setMessage(data.message || "Class moved.");
        setMoveEmail("");
        onChanged();
      }
    } catch {
      setError("Cannot reach the server.");
    }
    setBusy(false);
  };

  const selectClass =
    "rounded-md border border-edge bg-ink-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-mint-400/60";

  return (
    <div className="mt-5 rounded-lg border border-edge/70 bg-ink-850 p-4">
      <h3 className="text-sm font-semibold text-slate-100">Owner & co-teachers</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Owner: <span className="text-slate-300">{owner.name}</span> ({owner.email}). Co-teachers
        can edit the class, assignments, custom quests, reports and feedback.
      </p>
      {coTeachers.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {coTeachers.map((t) => (
            <li
              key={t.id}
              className="flex items-center gap-2 rounded-md border border-edge bg-ink-900 px-2.5 py-1 text-xs text-slate-300"
            >
              {t.name} <span className="text-slate-500">{t.email}</span>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => removeCoTeacher(t)}
                  aria-label={`Remove ${t.name} as co-teacher`}
                  className="text-slate-500 hover:text-red-300"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {isOwner ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="add-coteacher"
              className="mb-1 block text-xs font-medium text-slate-400"
            >
              Add a co-teacher
            </label>
            <div className="flex flex-wrap gap-2">
              <select
                id="add-coteacher"
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
                className={selectClass}
              >
                <option value="">Choose a teacher…</option>
                {others.map((t) => (
                  <option key={t.id} value={t.email}>
                    {t.name} ({t.email})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addCoTeacher}
                disabled={busy || !addEmail}
                className="rounded-md border border-edge px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-mint-400/50 hover:text-mint-300 disabled:opacity-60"
              >
                Add co-teacher
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="move-class" className="mb-1 block text-xs font-medium text-slate-400">
              Move class to another teacher
            </label>
            <div className="flex flex-wrap gap-2">
              <select
                id="move-class"
                value={moveEmail}
                onChange={(e) => setMoveEmail(e.target.value)}
                className={selectClass}
              >
                <option value="">Choose the new owner…</option>
                {teachers
                  .filter((t) => t.id !== owner.id)
                  .map((t) => (
                    <option key={t.id} value={t.email}>
                      {t.name} ({t.email})
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={moveClass}
                disabled={busy || !moveEmail}
                className="rounded-md border border-amber-400/40 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-400/10 disabled:opacity-60"
              >
                Move class
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-500">
          Only the owner or an admin can add co-teachers or move this class.
        </p>
      )}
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
