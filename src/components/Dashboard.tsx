"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CHAPTERS,
  CHAPTER_COUNT,
  QUEST_COUNT,
  TOTAL_XP,
  getQuest,
  levelFromXp,
} from "@/engine";
import { RichText } from "./QuestCard";
import {
  loadProgress,
  persistProgress,
  type PlayerUser,
} from "@/lib/player";
import { decodeSaveCode, encodeSaveCode } from "@/lib/savecode";

function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-md border border-mint-400/30 bg-mint-400/10 font-mono text-xs font-bold text-mint-400">
        $_
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold tracking-tight text-slate-100">BashQuest</span>
        <span className="hidden text-[11px] text-slate-500 sm:block">Linux terminal trainer</span>
      </span>
    </Link>
  );
}

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PlayerUser | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const [activeQuest, setActiveQuest] = useState<string | null>(null);

  const [panel, setPanel] = useState<"none" | "export" | "import">("none");
  const [exportCode, setExportCode] = useState("");
  const [importText, setImportText] = useState("");
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await loadProgress();
      if (cancelled) return;
      setUser(loaded.user);
      setCompleted(loaded.completed);
      setActiveQuest(loaded.activeQuest);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const completedSet = useMemo(() => new Set(completed), [completed]);
  const xp = useMemo(
    () => completed.reduce((sum, id) => sum + (getQuest(id)?.xp ?? 0), 0),
    [completed],
  );
  const { level, into, needed } = levelFromXp(xp);
  const badges = useMemo(
    () => CHAPTERS.filter((c) => c.quests.every((q) => completedSet.has(q.id))).length,
    [CHAPTERS, completedSet],
  );
  const nextQuestId = activeQuest ?? "1-1";
  const activeQuestTitle = getQuest(nextQuestId)?.title ?? "Start your first quest";
  const levelPct = Math.min(100, Math.round((into / needed) * 100));
  const totalPct = Math.min(100, Math.round((xp / TOTAL_XP) * 100));

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    window.location.assign("/dashboard");
  };

  const openExport = () => {
    setMessage(null);
    setExportCode(encodeSaveCode(completed, activeQuest));
    setPanel("export");
  };

  const openImport = () => {
    setMessage(null);
    setPanel("import");
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(exportCode);
      setMessage({ kind: "ok", text: "Save code copied to the clipboard." });
    } catch {
      setMessage({ kind: "error", text: "Copy failed. Select the code and copy it by hand." });
    }
  };

  const applyImport = async () => {
    const decoded = decodeSaveCode(importText);
    if (!decoded) {
      setMessage({
        kind: "error",
        text: "That is not a valid save code. Paste the full code that starts with BASHQUEST1:",
      });
      return;
    }
    const nextCompleted = decoded.completed;
    const nextActive = decoded.activeQuest ?? nextCompleted[0] ?? "1-1";
    setCompleted(nextCompleted);
    setActiveQuest(nextActive);
    await persistProgress(user, nextCompleted, nextActive);
    const nextXp = nextCompleted.reduce((sum, id) => sum + (getQuest(id)?.xp ?? 0), 0);
    setImportText("");
    setPanel("none");
    setMessage({
      kind: "ok",
      text: `Save imported: ${nextCompleted.length} quest${nextCompleted.length === 1 ? "" : "s"} completed, ${nextXp} XP.`,
    });
  };

  return (
    <div className="min-h-dvh bg-ink-950 text-slate-200">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-edge bg-ink-900 px-3 sm:px-5">
        <Logo />
        <nav className="ml-2 flex items-center gap-1 text-xs">
          <Link
            href="/"
            className="rounded-md px-2.5 py-1.5 text-slate-400 transition-colors hover:bg-ink-800 hover:text-slate-200"
          >
            Terminal
          </Link>
          <span className="rounded-md bg-mint-400/10 px-2.5 py-1.5 font-medium text-mint-300 ring-1 ring-inset ring-mint-400/30">
            Dashboard
          </span>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {user ? (
            <>
              <div className="hidden text-right leading-tight sm:block">
                <div className="max-w-[140px] truncate text-xs font-medium text-slate-200">
                  {user.name}
                </div>
                <div className="max-w-[140px] truncate text-[11px] text-slate-500">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="rounded-md border border-edge px-2.5 py-1.5 text-xs text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 transition-colors hover:bg-mint-300"
            >
              Sign in
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
        {/* Player card */}
        <section className="rounded-2xl border border-edge bg-ink-900 p-5 shadow-xl sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-mint-400/30 bg-mint-400/10 font-mono text-lg font-bold text-mint-300">
              {user ? user.name.trim().charAt(0).toUpperCase() || "Q" : "$_"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Your dashboard
              </p>
              <h1 className="mt-0.5 truncate text-xl font-semibold tracking-tight text-slate-100">
                {loading
                  ? "Loading your progress…"
                  : user
                    ? `Welcome back, ${user.name}`
                    : "Welcome, guest player"}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {user
                  ? "Your progress is saved to your account."
                  : "Progress is saved in this browser only. Sign in to save it to an account."}
              </p>

              <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-slate-300">
                  Level {level}
                  <span className="text-slate-600"> · </span>
                  <span className="text-mint-300">
                    {into}/{needed} XP to next level
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-slate-500">
                  {xp}/{TOTAL_XP} XP
                </span>
              </div>
              <div
                className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-ink-700"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={needed}
                aria-valuenow={into}
                aria-label="Level progress"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-[width] duration-500"
                  style={{ width: `${levelPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Next quest: <span className="text-slate-400">{activeQuestTitle}</span>
              </p>
            </div>

            <Link
              href={`/?quest=${encodeURIComponent(nextQuestId)}`}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-mint-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-mint-300"
            >
              Continue quest →
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-edge bg-ink-850 px-3.5 py-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">Quests done</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-slate-100">
                {completed.length}
                <span className="text-sm font-normal text-slate-500">/{QUEST_COUNT}</span>
              </div>
            </div>
            <div className="rounded-xl border border-edge bg-ink-850 px-3.5 py-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">XP earned</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-mint-300">
                {xp}
                <span className="text-sm font-normal text-slate-500">/{TOTAL_XP}</span>
              </div>
            </div>
            <div className="rounded-xl border border-edge bg-ink-850 px-3.5 py-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">Badges</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-amber-300">
                🏅 {badges}
                <span className="text-sm font-normal text-slate-500">/{CHAPTER_COUNT}</span>
              </div>
            </div>
            <div className="rounded-xl border border-edge bg-ink-850 px-3.5 py-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-500">Path progress</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-slate-100">
                {totalPct}%
              </div>
            </div>
          </div>
        </section>

        {/* Save code card */}
        <section className="rounded-2xl border border-edge bg-ink-900 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-100">Save code</h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-400">
                Play on another device. Use <span className="text-slate-300">Export Save</span> here
                to get a code, then use <span className="text-slate-300">Import Save</span> on the
                other device. A code holds your completed quests.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={openExport}
                className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 transition-colors hover:bg-mint-300"
              >
                Export Save
              </button>
              <button
                type="button"
                onClick={openImport}
                className="rounded-md border border-edge px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-mint-400/50 hover:text-mint-300"
              >
                Import Save
              </button>
            </div>
          </div>

          {panel === "export" && (
            <div className="mt-4 space-y-2">
              <label htmlFor="save-code" className="block text-xs font-medium text-slate-400">
                Your save code
              </label>
              <textarea
                id="save-code"
                readOnly
                value={exportCode}
                rows={4}
                onFocus={(e) => e.currentTarget.select()}
                className="thin-scroll w-full resize-none rounded-lg border border-edge bg-ink-950 p-3 font-mono text-[11px] leading-relaxed text-mint-200 outline-none focus:border-mint-400/60"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={copyCode}
                  className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 transition-colors hover:bg-mint-300"
                >
                  Copy code
                </button>
                <button
                  type="button"
                  onClick={() => setPanel("none")}
                  className="rounded-md border border-edge px-3 py-1.5 text-xs text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
                >
                  Close
                </button>
                <span className="text-[11px] text-slate-500">
                  Copy the whole code, including the start.
                </span>
              </div>
            </div>
          )}

          {panel === "import" && (
            <div className="mt-4 space-y-2">
              <label htmlFor="import-code" className="block text-xs font-medium text-slate-400">
                Paste a save code
              </label>
              <textarea
                id="import-code"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={4}
                placeholder="BASHQUEST1:..."
                spellCheck={false}
                className="thin-scroll w-full resize-none rounded-lg border border-edge bg-ink-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 placeholder:text-slate-600 outline-none focus:border-mint-400/60"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={applyImport}
                  disabled={!importText.trim()}
                  className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 transition-colors hover:bg-mint-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Import save
                </button>
                <button
                  type="button"
                  onClick={() => setPanel("none")}
                  className="rounded-md border border-edge px-3 py-1.5 text-xs text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
                >
                  Close
                </button>
                <span className="text-[11px] text-slate-500">
                  Import replaces your current progress.
                </span>
              </div>
            </div>
          )}

          {message && (
            <p
              role={message.kind === "error" ? "alert" : "status"}
              className={`mt-3 rounded-md border px-3 py-2 text-xs ${
                message.kind === "error"
                  ? "border-red-400/20 bg-red-400/10 text-red-300"
                  : "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
              }`}
            >
              {message.text}
            </p>
          )}
        </section>

        {/* Learning path */}
        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-slate-100">Learning path</h2>
              <p className="mt-0.5 text-sm text-slate-500">
                All {CHAPTER_COUNT} chapters and {QUEST_COUNT} quests. Click a chapter to read it in
                full and launch a quest.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-40 animate-pulse rounded-xl border border-edge bg-ink-900"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {CHAPTERS.map((ch) => {
                const done = ch.quests.filter((q) => completedSet.has(q.id)).length;
                const pct = Math.round((done / ch.quests.length) * 100);
                const earned = done === ch.quests.length;
                return (
                  <Link
                    key={ch.id}
                    href={`/chapters/${ch.id}`}
                    className="group flex flex-col rounded-xl border border-edge bg-ink-900 p-4 transition-colors hover:border-mint-400/40 hover:bg-ink-850"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-edge bg-ink-850 text-lg"
                        aria-hidden
                      >
                        {ch.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                          Chapter {ch.id}
                        </div>
                        <h3 className="truncate text-base font-semibold text-slate-100 group-hover:text-mint-300">
                          {ch.title}
                        </h3>
                      </div>
                      <span
                        className="shrink-0 text-slate-600 transition-colors group-hover:text-mint-300"
                        aria-hidden
                      >
                        →
                      </span>
                    </div>

                    <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-slate-400">
                      <RichText text={ch.explanation} />
                    </p>

                    <div className="mt-auto pt-4">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="tabular-nums">
                          {done}/{ch.quests.length} quests
                        </span>
                        <span className={earned ? "text-amber-300" : ""}>
                          {earned ? `🏅 ${ch.badge}` : "Details & quests →"}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-ink-700">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
