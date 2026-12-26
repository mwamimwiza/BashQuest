"use client";

import { useState } from "react";

interface ClassItem {
  id: number;
  name: string;
  code: string;
}

/** Pick the active class when a student belongs to more than one class. */
export function ClassSwitcher({
  classrooms,
  activeId,
}: {
  classrooms: ClassItem[];
  activeId: number | null;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (classrooms.length <= 1) return null;

  const change = async (id: number) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/student/class", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId: id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not switch class.");
        setBusy(false);
        return;
      }
      window.location.reload();
    } catch {
      setError("Cannot reach the server.");
      setBusy(false);
    }
  };

  return (
    <div className="mt-3">
      <label htmlFor="class-switcher" className="text-xs font-medium text-slate-400">
        Active class
      </label>
      <select
        id="class-switcher"
        value={activeId ?? ""}
        disabled={busy}
        onChange={(e) => change(Number(e.target.value))}
        className="mt-1 block w-full max-w-xs rounded-md border border-edge bg-ink-950 px-2.5 py-1.5 text-sm text-slate-100 outline-none focus:border-mint-400/60"
      >
        {classrooms.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} ({c.code})
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

/** Join one more class from inside a student account. */
export function JoinAnotherClass() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/teacher/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not join the class.");
        setBusy(false);
        return;
      }
      window.location.reload();
    } catch {
      setError("Cannot reach the server.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-400">
          Join another class (code)
        </span>
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ABC234"
          maxLength={10}
          className="w-36 rounded-md border border-edge bg-ink-950 px-2.5 py-1.5 font-mono text-sm uppercase tracking-wider text-slate-100 outline-none focus:border-mint-400/60"
        />
      </label>
      <button
        type="submit"
        disabled={busy || code.trim().length < 4}
        className="rounded-md border border-edge px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-mint-400/50 hover:text-mint-300 disabled:opacity-60"
      >
        Join class
      </button>
      {error && (
        <p role="alert" className="w-full text-xs text-red-300">
          {error}
        </p>
      )}
    </form>
  );
}
