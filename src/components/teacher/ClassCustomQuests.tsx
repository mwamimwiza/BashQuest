"use client";

import { useCallback, useEffect, useState } from "react";

interface CustomQuest {
  id: string;
  dbId: number;
  title: string;
  brief: string;
  hint: string;
  xp: number;
  check: Record<string, unknown>;
  createdAt: number;
}

type CheckKind = "cmd" | "history" | "file" | "dir" | "cwd" | "path";

const KIND_HELP: Record<CheckKind, string> = {
  cmd: "Pass when the student runs a command that matches this regular expression (for example: ^grep\\s).",
  history: "Pass when any earlier command matches this regular expression.",
  file: "Pass when this file exists and (optionally) contains the text.",
  dir: "Pass when this directory exists.",
  cwd: "Pass when the student is in this directory (for example: /home/quest).",
  path: "Pass when this file or directory does not exist.",
};

/** Teacher panel: build custom class quests with the same check system as built-in quests. */
export default function ClassCustomQuests({ classId }: { classId: number }) {
  const [items, setItems] = useState<CustomQuest[]>([]);
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [hint, setHint] = useState("");
  const [xp, setXp] = useState("25");
  const [kind, setKind] = useState<CheckKind>("cmd");
  const [target, setTarget] = useState("");
  const [contains, setContains] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/teacher/custom-quests?classId=${classId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { quests?: CustomQuest[] };
      setItems(data.quests ?? []);
    } catch {
      /* ignore */
    }
  }, [classId]);

  useEffect(() => {
    load();
  }, [load]);

  const buildCheck = (): Record<string, unknown> | null => {
    const value = target.trim();
    if (!value) return null;
    if (kind === "cmd" || kind === "history") {
      return { type: kind, re: value, flags: "i" };
    }
    if (!value.startsWith("/")) return null;
    if (kind === "file") {
      return contains.trim()
        ? { type: "file", path: value, includes: contains.trim() }
        : { type: "file", path: value };
    }
    if (kind === "path") return { type: "path", path: value, absent: true };
    return { type: kind, path: value };
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = buildCheck();
    if (title.trim().length < 2) {
      setError("Enter a quest title.");
      return;
    }
    if (brief.trim().length < 2) {
      setError("Write the task text for students.");
      return;
    }
    if (!check) {
      setError(
        kind === "cmd" || kind === "history"
          ? "Enter a pattern for the command check."
          : "Enter a full path that starts with /.",
      );
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/teacher/custom-quests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId,
          title,
          brief,
          hint,
          xp: Number(xp),
          check,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not create the quest.");
      } else {
        setTitle("");
        setBrief("");
        setHint("");
        setTarget("");
        setContains("");
        setXp("25");
        await load();
      }
    } catch {
      setError("Cannot reach the server.");
    }
    setBusy(false);
  };

  const remove = async (q: CustomQuest) => {
    if (!window.confirm(`Delete custom quest "${q.title}"?`)) return;
    setError(null);
    const res = await fetch(`/api/teacher/custom-quests?id=${q.dbId}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error || "Could not delete the quest.");
    await load();
  };

  const inputClass =
    "w-full rounded-md border border-edge bg-ink-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 outline-none focus:border-mint-400/60";

  return (
    <div className="mt-5 rounded-lg border border-edge/70 bg-ink-850 p-4">
      <h3 className="text-sm font-semibold text-slate-100">Custom class quests</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Build your own quests with the same check system as the built-in quests. Students in this
        class see them in the quest list for extra XP.
      </p>

      {items.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {items.map((q) => (
            <li
              key={q.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-edge bg-ink-900 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-medium text-slate-200">
                  {q.title} <span className="text-amber-300">+{q.xp} XP</span>
                </div>
                <div className="text-slate-500">{q.brief}</div>
                <div className="mt-0.5 truncate font-mono text-[10px] text-slate-600">
                  {JSON.stringify(q.check)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => remove(q)}
                className="rounded border border-edge px-2 py-1 text-[11px] text-slate-400 hover:border-red-400/40 hover:text-red-300"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-slate-500">No custom quests yet.</p>
      )}

      <form onSubmit={create} className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-400">Title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            placeholder="Find the biggest log file"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-400">XP (5–500)</span>
          <input
            type="number"
            min={5}
            max={500}
            value={xp}
            onChange={(e) => setXp(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-400">
            Task text for students (use backticks for commands)
          </span>
          <textarea
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="Use `wc -l` to count the lines in /var/log/app.log"
            className={`${inputClass} resize-y`}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-400">Hint (optional)</span>
          <input
            type="text"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            maxLength={300}
            placeholder="Start with cd /var/log"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-400">Check type</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as CheckKind)}
            className={inputClass}
          >
            <option value="cmd">Command matches pattern</option>
            <option value="history">Any earlier command matches pattern</option>
            <option value="file">File exists (and contains text)</option>
            <option value="dir">Directory exists</option>
            <option value="cwd">Current directory is</option>
            <option value="path">Path does not exist</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-400">
            {kind === "cmd" || kind === "history" ? "Pattern (regular expression)" : "Full path"}
          </span>
          <input
            type="text"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={kind === "cmd" || kind === "history" ? "^grep\\s" : "/home/quest/report.txt"}
            className={`${inputClass} font-mono`}
          />
        </label>
        {kind === "file" && (
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-slate-400">
              File must contain this text (optional)
            </span>
            <input
              type="text"
              value={contains}
              onChange={(e) => setContains(e.target.value)}
              maxLength={200}
              className={inputClass}
            />
          </label>
        )}
        <p className="text-[11px] text-slate-500 sm:col-span-2">{KIND_HELP[kind]}</p>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-mint-300 disabled:opacity-60"
          >
            Add custom quest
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
