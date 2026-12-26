"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getChapter } from "@/engine";
import { RichText } from "./QuestCard";
import { loadProgress } from "@/lib/player";

export default function ChapterDetail({ chapterId }: { chapterId: number }) {
  const chapter = getChapter(chapterId);
  const [loading, setLoading] = useState(true);
  const [completed, setCompleted] = useState<string[]>([]);
  const [allowed, setAllowed] = useState(true);
  const [classroomName, setClassroomName] = useState<string | null>(null);
  const [openHint, setOpenHint] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await loadProgress();
      if (cancelled) return;
      setCompleted(loaded.completed);
      if (loaded.classroom && loaded.classroom.chapters.length > 0) {
        setClassroomName(loaded.classroom.name);
        setAllowed(loaded.classroom.chapters.includes(chapterId));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const completedSet = useMemo(() => new Set(completed), [completed]);

  if (!chapter) {
    return (
      <div className="grid min-h-dvh place-items-center bg-ink-950 px-4 text-center text-slate-300">
        <div>
          <h1 className="text-lg font-semibold">Chapter not found</h1>
          <Link href="/dashboard" className="mt-3 inline-block text-sm text-mint-300">
            ← Back to the dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (!loading && !allowed) {
    return (
      <div className="grid min-dvh place-items-center bg-ink-950 px-4 py-10 text-center text-slate-300">
        <div className="max-w-md">
          <h1 className="text-lg font-semibold">This chapter is not in your class</h1>
          <p className="mt-2 text-sm text-slate-400">
            Class {classroomName ?? ""} does not include Chapter {chapterId}: {chapter.title}. Ask
            your teacher if you need it.
          </p>
          <Link href="/dashboard" className="mt-4 inline-block text-sm text-mint-300">
            ← Back to the dashboard
          </Link>
        </div>
      </div>
    );
  }

  const doneCount = chapter.quests.filter((q) => completedSet.has(q.id)).length;
  const chapterXp = chapter.quests.reduce((sum, q) => sum + q.xp, 0);
  const earnedXp = chapter.quests
    .filter((q) => completedSet.has(q.id))
    .reduce((sum, q) => sum + q.xp, 0);
  const pct = Math.round((doneCount / chapter.quests.length) * 100);
  const allDone = doneCount === chapter.quests.length;
  const firstOpen = chapter.quests.find((q) => !completedSet.has(q.id));
  const launchId = firstOpen?.id ?? (allDone ? chapter.quests[0].id : chapter.quests[0].id);
  const hasPrev = chapterId > 1;
  const hasNext = !!getChapter(chapterId + 1);
  void loading;

  return (
    <div className="min-h-dvh bg-ink-950 text-slate-200">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-edge bg-ink-900 px-3 sm:px-5">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-md border border-mint-400/30 bg-mint-400/10 font-mono text-xs font-bold text-mint-400">
            $_
          </span>
          <span className="hidden text-sm font-semibold tracking-tight text-slate-100 sm:block">
            BashQuest
          </span>
        </Link>
        <nav className="ml-2 flex items-center gap-1 text-xs">
          <Link
            href="/dashboard"
            className="rounded-md px-2.5 py-1.5 text-slate-400 transition-colors hover:bg-ink-800 hover:text-slate-200"
          >
            Dashboard
          </Link>
          <Link
            href="/"
            className="rounded-md px-2.5 py-1.5 text-slate-400 transition-colors hover:bg-ink-800 hover:text-slate-200"
          >
            Terminal
          </Link>
          <Link
            href="/learn"
            className="rounded-md px-2.5 py-1.5 text-slate-400 transition-colors hover:bg-ink-800 hover:text-slate-200"
          >
            Learn
          </Link>
        </nav>
      </header>

      <main id="main-content" className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Link href="/dashboard" className="transition-colors hover:text-mint-300">
            ← All chapters
          </Link>
          <span aria-hidden>·</span>
          <span>Chapter {chapter.id}</span>
        </div>

        <section className="rounded-2xl border border-edge bg-ink-900 p-5 shadow-xl sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <span
              className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-edge bg-ink-850 text-2xl"
              aria-hidden
            >
              {chapter.icon}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Chapter {chapter.id}
              </div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">
                {chapter.title}
              </h1>
              <p className="mt-1 text-sm text-slate-400">{chapter.subtitle}</p>
            </div>
            <span
              className={`shrink-0 self-start rounded-md border px-2.5 py-1 text-xs font-medium ${
                allDone
                  ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                  : "border-edge bg-ink-850 text-slate-400"
              }`}
            >
              {allDone ? `🏅 ${chapter.badge}` : `Badge: ${chapter.badge}`}
            </span>
          </div>

          <div className="mt-5 rounded-xl border border-edge/70 bg-ink-850 p-4 sm:p-5">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Brief explanation
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-300 sm:text-[15px]">
              <RichText text={chapter.explanation} />
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
            <span className="tabular-nums">
              <span className="text-slate-200">{chapter.quests.length}</span> quests
            </span>
            <span className="tabular-nums">
              <span className="text-amber-300">{earnedXp}</span>/{chapterXp} XP earned
            </span>
            <span className="tabular-nums">
              <span className="text-slate-200">{doneCount}</span>/{chapter.quests.length} done
            </span>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-ink-700">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-[width] duration-500"
              style={{ width: `${loading ? 0 : pct}%` }}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href={`/?quest=${encodeURIComponent(launchId)}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-mint-400 px-4 py-2.5 text-sm font-semibold text-ink-950 transition-colors hover:bg-mint-300"
            >
              {allDone ? "Practice this chapter →" : "Launch this chapter →"}
            </Link>
            <span className="text-xs text-slate-500">
              {allDone
                ? "All quests here are complete. You can replay any quest below."
                : "Starts with the first unfinished quest in this chapter."}
            </span>
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-slate-100">
                Quests in this chapter
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Read the brief, then launch the quest to open it in the terminal.
              </p>
            </div>
            <span className="shrink-0 text-xs tabular-nums text-slate-500">
              {doneCount}/{chapter.quests.length} done
            </span>
          </div>

          <ol className="space-y-3">
            {chapter.quests.map((quest, idx) => {
              const done = completedSet.has(quest.id);
              const hintShown = openHint === quest.id;
              return (
                <li
                  key={quest.id}
                  className={`rounded-xl border p-4 sm:p-5 ${
                    done ? "border-emerald-400/20 bg-ink-900/70" : "border-edge bg-ink-900"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] font-semibold ${
                          done
                            ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-300"
                            : "border-edge bg-ink-850 text-slate-400"
                        }`}
                      >
                        {done ? "✓" : idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-100">{quest.title}</h3>
                          {done && (
                            <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
                              Completed
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                          <RichText text={quest.brief} />
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md border border-amber-400/20 bg-amber-400/10 px-2 py-1 text-xs font-semibold tabular-nums text-amber-300">
                      +{quest.xp} XP
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-3 pl-9">
                    <Link
                      href={`/?quest=${encodeURIComponent(quest.id)}`}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        done
                          ? "border border-edge text-slate-300 hover:border-mint-400/50 hover:text-mint-300"
                          : "bg-mint-400 text-ink-950 hover:bg-mint-300"
                      }`}
                    >
                      {done ? "Replay quest →" : "Launch quest →"}
                    </Link>
                    <button
                      type="button"
                      onClick={() => setOpenHint(hintShown ? null : quest.id)}
                      className="text-xs font-medium text-slate-400 transition-colors hover:text-mint-300"
                      aria-expanded={hintShown}
                    >
                      {hintShown ? "Hide hint" : "Show hint"}
                    </button>
                    {hintShown && (
                      <span className="w-full text-xs leading-relaxed text-slate-400 sm:w-auto">
                        <span aria-hidden>💡 </span>
                        <RichText text={quest.hint} />
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="flex items-center justify-between gap-3 border-t border-edge pt-5 text-xs">
          {hasPrev ? (
            <Link
              href={`/chapters/${chapterId - 1}`}
              className="text-slate-400 transition-colors hover:text-mint-300"
            >
              ← Chapter {chapterId - 1}
            </Link>
          ) : (
            <span />
          )}
          {hasNext ? (
            <Link
              href={`/chapters/${chapterId + 1}`}
              className="text-slate-400 transition-colors hover:text-mint-300"
            >
              Chapter {chapterId + 1} →
            </Link>
          ) : (
            <span />
          )}
        </div>
      </main>
    </div>
  );
}
