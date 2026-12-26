"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ALL_QUESTS,
  QUEST_COUNT,
  badgesFromCompleted,
  checkQuest,
  createShell,
  executeLine,
  formatPrompt,
  getChapter,
  getQuest,
  levelFromXp,
} from "@/engine";
import type { ShellState } from "@/engine";
import { GUEST_KEY } from "@/lib/player";
import TerminalView, { type TerminalResult } from "./TerminalView";
import TopBar from "./TopBar";
import Sidebar from "./Sidebar";
import QuestCard from "./QuestCard";

interface User {
  id: number;
  email: string;
  name: string;
}

interface SavedProgress {
  completed: string[];
  activeQuest: string | null;
}

const FIRST_QUEST = ALL_QUESTS[0].id;

function validQuestIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id === "string" && getQuest(id)) seen.add(id);
  }
  return [...seen];
}

function firstIncomplete(completed: string[]): string {
  const done = new Set(completed);
  return ALL_QUESTS.find((q) => !done.has(q.id))?.id ?? ALL_QUESTS[ALL_QUESTS.length - 1].id;
}

export default function Workspace() {
  const shellRef = useRef<ShellState | null>(null);
  if (!shellRef.current) shellRef.current = createShell();

  const [terminalKey, setTerminalKey] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const [activeQuestId, setActiveQuestId] = useState<string>(FIRST_QUEST);
  const [hintOpen, setHintOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Refs mirror the state so the terminal callback always sees fresh values.
  const userRef = useRef<User | null>(null);
  const completedRef = useRef<string[]>([]);
  const activeRef = useRef<string>(FIRST_QUEST);

  const persist = useCallback((comp: string[], active: string) => {
    if (userRef.current) {
      fetch("/api/progress", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: comp, activeQuest: active }),
      }).catch(() => {});
    } else {
      try {
        localStorage.setItem(GUEST_KEY, JSON.stringify({ completed: comp, activeQuest: active }));
      } catch {
        /* storage may be unavailable */
      }
    }
  }, []);

  // Load saved progress (account) or local guest progress on first mount.
  // A ?quest=ID link (from the dashboard or a chapter page) picks that quest.
  useEffect(() => {
    let cancelled = false;
    const requestedParam =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("quest")
        : null;
    const requested = requestedParam && getQuest(requestedParam) ? requestedParam : null;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await res.json()) as {
          user: User | null;
          progress: SavedProgress | null;
        };
        if (cancelled) return;
        if (data.user) {
          const comp = validQuestIds(data.progress?.completed);
          const active =
            requested ??
            (data.progress?.activeQuest && getQuest(data.progress.activeQuest)
              ? data.progress.activeQuest
              : firstIncomplete(comp));
          userRef.current = data.user;
          setUser(data.user);
          completedRef.current = comp;
          setCompleted(comp);
          activeRef.current = active;
          setActiveQuestId(active);
          if (requested) persist(comp, active);
          return;
        }
      } catch {
        /* fall through to guest mode */
      }
      if (cancelled) return;
      try {
        const raw = localStorage.getItem(GUEST_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as SavedProgress;
          const comp = validQuestIds(saved?.completed);
          const active =
            requested ??
            (saved?.activeQuest && getQuest(saved.activeQuest)
              ? saved.activeQuest
              : firstIncomplete(comp));
          completedRef.current = comp;
          setCompleted(comp);
          activeRef.current = active;
          setActiveQuestId(active);
          if (requested) persist(comp, active);
          return;
        }
      } catch {
        /* ignore corrupt guest data */
      }
      if (requested) {
        activeRef.current = requested;
        setActiveQuestId(requested);
        persist(completedRef.current, requested);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [persist]);

  // The terminal calls this for every entered line.
  const execute = useCallback(
    (line: string): TerminalResult => {
      const shell = shellRef.current!;
      const res = executeLine(shell, line);
      const record = shell.records[shell.records.length - 1] ?? null;
      let notice: string | undefined;

      if (record) {
        const quest = getQuest(activeRef.current);
        if (
          quest &&
          !completedRef.current.includes(quest.id) &&
          checkQuest(quest, { shell, record })
        ) {
          const next = [...completedRef.current, quest.id];
          completedRef.current = next;
          setCompleted(next);
          // Move to the next unfinished quest so the player can keep typing.
          const nextId = ALL_QUESTS.find((q) => !next.includes(q.id))?.id ?? quest.id;
          activeRef.current = nextId;
          setActiveQuestId(nextId);
          setHintOpen(false);
          persist(next, nextId);
          notice = `Quest complete: ${quest.title} (+${quest.xp} XP)`;
        }
      }
      return { ...res, notice };
    },
    [persist],
  );

  const getPrompt = useCallback(() => formatPrompt(shellRef.current!), []);

  const selectQuest = useCallback(
    (id: string) => {
      if (!getQuest(id)) return;
      activeRef.current = id;
      setActiveQuestId(id);
      setHintOpen(false);
      setSidebarOpen(false);
      persist(completedRef.current, id);
    },
    [persist],
  );

  const nextQuest = useCallback(() => {
    const idx = ALL_QUESTS.findIndex((q) => q.id === activeRef.current);
    const after = ALL_QUESTS.slice(idx + 1).find((q) => !completedRef.current.includes(q.id));
    const target = after ?? ALL_QUESTS.find((q) => !completedRef.current.includes(q.id));
    if (target) selectQuest(target.id);
  }, [selectQuest]);

  const resetSandbox = useCallback(() => {
    shellRef.current = createShell();
    setTerminalKey((k) => k + 1);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    window.location.assign("/");
  }, []);

  const completedSet = useMemo(() => new Set(completed), [completed]);
  const xp = useMemo(
    () => completed.reduce((sum, id) => sum + (getQuest(id)?.xp ?? 0), 0),
    [completed],
  );
  const badges = useMemo(() => badgesFromCompleted(completed), [completed]);
  void levelFromXp;

  const quest = getQuest(activeQuestId) ?? ALL_QUESTS[0];
  const chapter = getChapter(quest.chapter)!;
  const isDone = completedSet.has(quest.id);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ink-950 text-slate-200">
      <TopBar
        user={user}
        xp={xp}
        completedCount={completed.length}
        badges={badges}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onLogout={logout}
      />

      <div className="flex min-h-0 flex-1">
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/60 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden
          />
        )}

        <Sidebar
          completed={completedSet}
          activeQuestId={activeQuestId}
          onSelect={selectQuest}
          open={sidebarOpen}
        />

        <main className="flex min-w-0 flex-1 flex-col">
          <QuestCard
            quest={quest}
            chapter={chapter}
            completed={isDone}
            hintOpen={hintOpen}
            onToggleHint={() => setHintOpen((h) => !h)}
            onNext={nextQuest}
            hasNext={completed.length < QUEST_COUNT}
          />

          <div className="flex items-center justify-between gap-2 border-b border-edge bg-ink-900/40 px-4 py-1.5 text-[11px] text-slate-500 sm:px-5">
            <span className="truncate">
              Sandbox: <span className="font-mono text-slate-400">quest@bashquest</span> · files
              stay until you reset the sandbox
            </span>
            <button
              type="button"
              onClick={resetSandbox}
              className="shrink-0 rounded border border-edge px-2 py-0.5 text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
            >
              Reset sandbox
            </button>
          </div>

          <div className="min-h-0 flex-1 bg-ink-900 p-2 sm:p-3">
            <div className="h-full overflow-hidden rounded-lg border border-edge bg-ink-900">
              <TerminalView key={terminalKey} onExecute={execute} getPrompt={getPrompt} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
