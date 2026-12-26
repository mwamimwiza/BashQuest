"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ALL_QUESTS,
  CHAPTERS,
  CHALLENGES,
  TOTAL_XP,
  checkQuest,
  createShell,
  evaluateCheck,
  executeLine,
  formatPrompt,
  getChallenge,
  getChapter,
  getQuest,
  type Chapter,
  type ShellState,
} from "@/engine";
import { GUEST_KEY } from "@/lib/player";
import TerminalView, { type TerminalResult } from "./TerminalView";
import TopBar from "./TopBar";
import Sidebar from "./Sidebar";
import QuestCard from "./QuestCard";

interface User {
  id: number;
  email: string;
  name: string;
  role: string;
}

interface Classroom {
  id: number;
  name: string;
  code: string;
  chapters: number[];
  teacherName: string;
}

interface SavedProgress {
  completed: string[];
  activeQuest: string | null;
  challenges: string[];
  activeChallenge: string | null;
}

function validQuestIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id === "string" && getQuest(id)) seen.add(id);
  }
  return [...seen];
}

function validChallengeIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id === "string" && getChallenge(id)) seen.add(id);
  }
  return [...seen];
}

function visibleFrom(classroom: Classroom | null): Chapter[] {
  if (classroom && classroom.chapters.length > 0) {
    const allowed = new Set(classroom.chapters);
    const list = CHAPTERS.filter((c) => allowed.has(c.id));
    if (list.length > 0) return list;
  }
  return CHAPTERS;
}

function firstIncomplete(quests: { id: string }[], completed: string[]): string {
  const done = new Set(completed);
  return quests.find((q) => !done.has(q.id))?.id ?? quests[quests.length - 1]?.id ?? ALL_QUESTS[0].id;
}

export default function Workspace() {
  const shellRef = useRef<ShellState | null>(null);
  if (!shellRef.current) shellRef.current = createShell();

  const [terminalKey, setTerminalKey] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const [completedChallenges, setCompletedChallenges] = useState<string[]>([]);
  const [activeQuestId, setActiveQuestId] = useState<string>(ALL_QUESTS[0].id);
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const userRef = useRef<User | null>(null);
  const classroomRef = useRef<Classroom | null>(null);
  const completedRef = useRef<string[]>([]);
  const challengesRef = useRef<string[]>([]);
  const activeQuestRef = useRef<string>(ALL_QUESTS[0].id);
  const activeChallengeRef = useRef<string | null>(null);

  const persist = useCallback(
    (
      comp: string[],
      activeQ: string | null,
      chals: string[],
      activeC: string | null,
    ) => {
      if (userRef.current) {
        fetch("/api/progress", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            completed: comp,
            activeQuest: activeQ,
            challenges: chals,
            activeChallenge: activeC,
          }),
        })
          .then((r) => r.json())
          .then((data: { progress?: { streak?: number } }) => {
            if (typeof data.progress?.streak === "number") setStreak(data.progress.streak);
          })
          .catch(() => {});
      } else {
        try {
          localStorage.setItem(
            GUEST_KEY,
            JSON.stringify({
              completed: comp,
              activeQuest: activeQ,
              challenges: chals,
              activeChallenge: activeC,
            }),
          );
        } catch {
          /* storage may be unavailable */
        }
      }
    },
    [],
  );

  // Load saved progress (account) or local guest progress on first mount.
  useEffect(() => {
    let cancelled = false;
    const requestedParam =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("quest")
        : null;
    const requested = requestedParam;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await res.json()) as {
          user: User | null;
          progress: (Partial<SavedProgress> & { streak?: number }) | null;
          classroom: Classroom | null;
        };
        if (cancelled) return;
        if (data.user) {
          const vis = visibleFrom(data.classroom ?? null);
          const visQuests = vis.flatMap((c) => c.quests);
          const comp = validQuestIds(data.progress?.completed);
          const chals = validChallengeIds(data.progress?.challenges);
          const reqChallenge =
            requested && getChallenge(requested) ? requested : null;
          const reqQuest =
            requested && getQuest(requested) && visQuests.some((q) => q.id === requested)
              ? requested
              : null;
          const activeQuest =
            reqQuest ??
            (data.progress?.activeQuest &&
            visQuests.some((q) => q.id === data.progress?.activeQuest)
              ? data.progress.activeQuest
              : firstIncomplete(visQuests, comp));
          const activeChallenge =
            reqChallenge ??
            (data.progress?.activeChallenge && getChallenge(data.progress.activeChallenge)
              ? data.progress.activeChallenge
              : null);
          userRef.current = data.user;
          classroomRef.current = data.classroom ?? null;
          completedRef.current = comp;
          challengesRef.current = chals;
          activeQuestRef.current = activeQuest;
          activeChallengeRef.current = activeChallenge;
          setUser(data.user);
          setClassroom(data.classroom ?? null);
          setCompleted(comp);
          setCompletedChallenges(chals);
          setActiveQuestId(activeQuest);
          setActiveChallengeId(activeChallenge);
          setStreak(data.progress?.streak ?? 0);
          if (requested) persist(comp, activeQuest, chals, activeChallenge);
          return;
        }
      } catch {
        /* fall through to guest mode */
      }
      if (cancelled) return;
      try {
        const raw = localStorage.getItem(GUEST_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as Partial<SavedProgress>;
          const comp = validQuestIds(saved?.completed);
          const chals = validChallengeIds(saved?.challenges);
          const reqChallenge = requested && getChallenge(requested) ? requested : null;
          const reqQuest = requested && getQuest(requested) ? requested : null;
          const activeQuest =
            reqQuest ??
            (saved?.activeQuest && getQuest(saved.activeQuest)
              ? saved.activeQuest
              : firstIncomplete(ALL_QUESTS, comp));
          const activeChallenge =
            reqChallenge ??
            (saved?.activeChallenge && getChallenge(saved.activeChallenge)
              ? saved.activeChallenge
              : null);
          completedRef.current = comp;
          challengesRef.current = chals;
          activeQuestRef.current = activeQuest;
          activeChallengeRef.current = activeChallenge;
          setCompleted(comp);
          setCompletedChallenges(chals);
          setActiveQuestId(activeQuest);
          setActiveChallengeId(activeChallenge);
          if (requested) persist(comp, activeQuest, chals, activeChallenge);
          return;
        }
      } catch {
        /* ignore corrupt guest data */
      }
      if (requested) {
        if (getChallenge(requested)) {
          activeChallengeRef.current = requested;
          setActiveChallengeId(requested);
        } else if (getQuest(requested)) {
          activeQuestRef.current = requested;
          setActiveQuestId(requested);
        }
        persist(
          completedRef.current,
          activeQuestRef.current,
          challengesRef.current,
          activeChallengeRef.current,
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [persist]);

  const execute = useCallback(
    (line: string): TerminalResult => {
      const shell = shellRef.current!;
      const res = executeLine(shell, line);
      const record = shell.records[shell.records.length - 1] ?? null;
      let notice: string | undefined;

      if (record) {
        const ctx = { shell, record };
        const activeChallenge = activeChallengeRef.current;
        if (activeChallenge) {
          const challenge = getChallenge(activeChallenge);
          if (
            challenge &&
            !challengesRef.current.includes(challenge.id) &&
            evaluateCheck(challenge.check, ctx)
          ) {
            const next = [...challengesRef.current, challenge.id];
            challengesRef.current = next;
            setCompletedChallenges(next);
            persist(completedRef.current, activeQuestRef.current, next, activeChallenge);
            notice = `Challenge complete: ${challenge.title} (+${challenge.xp} XP)`;
          }
          return { ...res, notice };
        }

        const quest = getQuest(activeQuestRef.current);
        if (
          quest &&
          !completedRef.current.includes(quest.id) &&
          checkQuest(quest, ctx)
        ) {
          const next = [...completedRef.current, quest.id];
          completedRef.current = next;
          setCompleted(next);
          const visibleQuests = visibleFrom(classroomRef.current).flatMap((c) => c.quests);
          const pool = visibleQuests.some((q) => q.id === quest.id) ? visibleQuests : ALL_QUESTS;
          const nextId = firstIncomplete(pool, next);
          activeQuestRef.current = nextId;
          setActiveQuestId(nextId);
          setHintOpen(false);
          persist(next, nextId, challengesRef.current, null);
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
      if (getChallenge(id)) {
        // Challenges are open to everyone, even students in limited classes.
        activeChallengeRef.current = id;
        setActiveChallengeId(id);
        setHintOpen(false);
        setSidebarOpen(false);
        persist(completedRef.current, activeQuestRef.current, challengesRef.current, id);
        return;
      }
      if (!getQuest(id)) return;
      const allowed = visibleFrom(classroomRef.current).some((c) =>
        c.quests.some((q) => q.id === id),
      );
      if (!allowed) return;
      activeQuestRef.current = id;
      activeChallengeRef.current = null;
      setActiveQuestId(id);
      setActiveChallengeId(null);
      setHintOpen(false);
      setSidebarOpen(false);
      persist(completedRef.current, id, challengesRef.current, null);
    },
    [persist],
  );

  const nextQuest = useCallback(() => {
    const pool = visibleFrom(classroomRef.current).flatMap((c) => c.quests);
    const idx = pool.findIndex((q) => q.id === activeQuestRef.current);
    const after = pool.slice(idx + 1).find((q) => !completedRef.current.includes(q.id));
    const target = after ?? pool.find((q) => !completedRef.current.includes(q.id));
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

  const visibleChapters = useMemo(() => visibleFrom(classroom), [classroom]);
  const visibleQuests = useMemo(
    () => visibleChapters.flatMap((c) => c.quests),
    [visibleChapters],
  );
  const completedSet = useMemo(() => new Set(completed), [completed]);
  const challengesSet = useMemo(() => new Set(completedChallenges), [completedChallenges]);
  const xp = useMemo(
    () =>
      completed.reduce((sum, id) => sum + (getQuest(id)?.xp ?? 0), 0) +
      completedChallenges.reduce((sum, id) => sum + (getChallenge(id)?.xp ?? 0), 0),
    [completed, completedChallenges],
  );
  const badges = useMemo(
    () => visibleChapters.filter((c) => c.quests.every((q) => completedSet.has(q.id))),
    [completedSet, visibleChapters],
  );
  const totalXp =
    visibleQuests.reduce((sum, q) => sum + q.xp, 0) +
    CHALLENGES.reduce((sum, c) => sum + c.xp, 0);
  const baseTotalXp = Math.max(TOTAL_XP, totalXp);

  const activeId = activeChallengeId ?? activeQuestId;
  const activeChallenge = activeChallengeId ? getChallenge(activeChallengeId) : undefined;
  const quest = getQuest(activeQuestId) ?? visibleQuests[0] ?? ALL_QUESTS[0];
  const chapter = getChapter(quest.chapter)!;
  const isDone = activeChallenge
    ? challengesSet.has(activeChallenge.id)
    : completedSet.has(quest.id);
  const hasNextQuest =
    visibleQuests.some((q) => !completedSet.has(q.id)) || completed.length < ALL_QUESTS.length;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ink-950 text-slate-200">
      <TopBar
        user={user}
        xp={xp}
        completedCount={completed.length}
        questCount={visibleQuests.length}
        totalXp={baseTotalXp}
        badges={badges}
        badgeCount={visibleChapters.length}
        streak={streak}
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
          chapters={visibleChapters}
          completed={completedSet}
          challenges={challengesSet}
          activeId={activeId}
          onSelect={selectQuest}
          open={sidebarOpen}
        />

        <main className="flex min-w-0 flex-1 flex-col">
          {activeChallenge ? (
            <QuestCard
              eyebrow={`Open challenge · ${activeChallenge.topic}`}
              icon="🔥"
              title={activeChallenge.title}
              brief={activeChallenge.brief}
              xp={activeChallenge.xp}
              completed={isDone}
              hasNext={false}
            />
          ) : (
            <QuestCard
              eyebrow={`Chapter ${chapter.id} · ${chapter.title}`}
              icon={chapter.icon}
              title={quest.title}
              brief={quest.brief}
              xp={quest.xp}
              completed={isDone}
              hint={quest.hint}
              hintOpen={hintOpen}
              onToggleHint={() => setHintOpen((h) => !h)}
              onNext={nextQuest}
              hasNext={hasNextQuest}
            />
          )}

          {classroom && (
            <div className="border-b border-edge bg-mint-400/5 px-4 py-1.5 text-[11px] text-mint-200/90 sm:px-5">
              Class: <span className="font-medium">{classroom.name}</span> · code{" "}
              <span className="font-mono">{classroom.code}</span> · Teacher:{" "}
              {classroom.teacherName} · This class covers {classroom.chapters.length} chapter
              {classroom.chapters.length === 1 ? "" : "s"}. Open challenges are always available.
            </div>
          )}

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
