"use client";

import Link from "next/link";
import {
  CHAPTER_COUNT,
  QUEST_COUNT,
  TOTAL_XP,
  levelFromXp,
  type Chapter,
} from "@/engine";

interface Props {
  user: { name: string; email: string } | null;
  xp: number;
  completedCount: number;
  badges: Chapter[];
  onToggleSidebar: () => void;
  onLogout: () => void;
}

export default function TopBar({
  user,
  xp,
  completedCount,
  badges,
  onToggleSidebar,
  onLogout,
}: Props) {
  const { level } = levelFromXp(xp);
  const pct = Math.min(100, Math.round((xp / TOTAL_XP) * 100));
  const badgeTitles = badges.map((b) => `${b.icon} ${b.badge}`).join(", ");

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-edge bg-ink-900 px-3 sm:px-4">
      <button
        type="button"
        onClick={onToggleSidebar}
        aria-label="Toggle quest list"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-edge text-slate-400 hover:border-slate-600 hover:text-slate-200 lg:hidden"
      >
        ☰
      </button>

      <Link href="/" className="flex shrink-0 items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-md border border-mint-400/30 bg-mint-400/10 font-mono text-xs font-bold text-mint-400">
          $_
        </span>
        <span className="hidden leading-tight sm:block">
          <span className="block text-sm font-semibold tracking-tight text-slate-100">
            BashQuest
          </span>
          <span className="block text-[11px] text-slate-500">Linux terminal trainer</span>
        </span>
      </Link>

      <Link
        href="/dashboard"
        aria-label="Open the dashboard"
        className="flex shrink-0 items-center gap-1.5 rounded-md border border-edge px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:border-mint-400/50 hover:text-mint-300"
      >
        <span aria-hidden>📊</span>
        <span className="hidden sm:inline">Dashboard</span>
      </Link>

      <div className="mx-auto flex min-w-0 max-w-2xl flex-1 items-center gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-medium text-slate-300">
              Level {level}
              <span className="text-slate-600"> · </span>
              <span className="text-mint-300">{xp} XP</span>
            </span>
            <span className="hidden shrink-0 tabular-nums text-slate-500 sm:inline">
              {completedCount}/{QUEST_COUNT} quests · {xp}/{TOTAL_XP} XP
            </span>
            <span className="shrink-0 tabular-nums text-slate-500 sm:hidden">
              {completedCount}/{QUEST_COUNT}
            </span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-ink-700"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={TOTAL_XP}
            aria-valuenow={xp}
            aria-label="XP progress"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div
          className="hidden shrink-0 items-center gap-1.5 rounded-md border border-edge bg-ink-850 px-2.5 py-1.5 text-xs text-slate-300 md:flex"
          title={badgeTitles || "Complete a chapter to earn its badge"}
        >
          <span aria-hidden>🏅</span>
          <span className="font-semibold tabular-nums">
            {badges.length}
            <span className="text-slate-500">/{CHAPTER_COUNT}</span>
          </span>
          <span className="text-slate-500">badges</span>
        </div>
      </div>

      {user ? (
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden text-right leading-tight sm:block">
            <div className="max-w-[140px] truncate text-xs font-medium text-slate-200">
              {user.name}
            </div>
            <div className="max-w-[140px] truncate text-[11px] text-slate-500">
              {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-md border border-edge px-2.5 py-1.5 text-xs text-slate-400 hover:border-slate-600 hover:text-slate-200"
          >
            Sign out
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden text-[11px] text-slate-500 md:inline">
            Progress is not saved
          </span>
          <Link
            href="/login"
            className="rounded-md bg-mint-400 px-3 py-1.5 text-xs font-semibold text-ink-950 transition-colors hover:bg-mint-300"
          >
            Sign in
          </Link>
        </div>
      )}
    </header>
  );
}
