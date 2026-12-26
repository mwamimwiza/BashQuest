import { ALL_QUESTS, CHALLENGES, getChallenge, getQuest } from "@/engine";
import type { Role } from "./auth";
import type { ClassroomInfo } from "./auth";

export interface PlayerUser {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface SavedProgress {
  completed: string[];
  activeQuest: string | null;
  challenges: string[];
  activeChallenge: string | null;
}

export const GUEST_KEY = "bashquest_guest_progress_v1";

/** Keep only real quest ids and drop duplicates. */
export function sanitizeCompleted(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id === "string" && (getQuest(id) || /^cq:\d+$/.test(id))) seen.add(id);
  }
  return [...seen];
}

export function sanitizeChallenges(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id === "string" && getChallenge(id)) seen.add(id);
  }
  return [...seen];
}

/** The first quest that is not completed yet. */
export function firstIncomplete(completed: string[]): string {
  const done = new Set(completed);
  return ALL_QUESTS.find((q) => !done.has(q.id))?.id ?? ALL_QUESTS[ALL_QUESTS.length - 1].id;
}

/** Read guest progress from this browser (localStorage). */
export function readGuestProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    if (!raw) return { completed: [], activeQuest: null, challenges: [], activeChallenge: null };
    const saved = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      completed: sanitizeCompleted(saved?.completed),
      activeQuest:
        typeof saved?.activeQuest === "string" && getQuest(saved.activeQuest)
          ? saved.activeQuest
          : null,
      challenges: sanitizeChallenges(saved?.challenges),
      activeChallenge:
        typeof saved?.activeChallenge === "string" && getChallenge(saved.activeChallenge)
          ? saved.activeChallenge
          : null,
    };
  } catch {
    return { completed: [], activeQuest: null, challenges: [], activeChallenge: null };
  }
}

/** Save guest progress to this browser (localStorage). */
export function writeGuestProgress(
  completed: string[],
  activeQuest: string | null,
  challenges: string[] = [],
  activeChallenge: string | null = null,
): void {
  try {
    localStorage.setItem(
      GUEST_KEY,
      JSON.stringify({ completed, activeQuest, challenges, activeChallenge }),
    );
  } catch {
    /* storage may be unavailable */
  }
}

export interface LoadedProgress {
  user: PlayerUser | null;
  completed: string[];
  activeQuest: string;
  challenges: string[];
  activeChallenge: string | null;
  classroom: ClassroomInfo | null;
  classrooms: ClassroomInfo[];
  streak: number;
  bestStreak: number;
}

interface MeResponse {
  user: PlayerUser | null;
  progress: (Partial<SavedProgress> & { streak?: number; bestStreak?: number }) | null;
  classroom?: ClassroomInfo | null;
  classrooms?: ClassroomInfo[] | null;
}

/** Load progress from the account when signed in, else from localStorage. */
export async function loadProgress(): Promise<LoadedProgress> {
  try {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    const data = (await res.json()) as MeResponse;
    if (data.user) {
      const completed = sanitizeCompleted(data.progress?.completed);
      const challenges = sanitizeChallenges(data.progress?.challenges);
      const activeQuest =
        data.progress?.activeQuest && getQuest(data.progress.activeQuest)
          ? data.progress.activeQuest
          : firstIncomplete(completed);
      const activeChallenge =
        data.progress?.activeChallenge && getChallenge(data.progress.activeChallenge)
          ? data.progress.activeChallenge
          : null;
      return {
        user: data.user,
        completed,
        activeQuest,
        challenges,
        activeChallenge,
        classroom: data.classroom ?? null,
        classrooms: data.classrooms ?? [],
        streak: data.progress?.streak ?? 0,
        bestStreak: data.progress?.bestStreak ?? 0,
      };
    }
  } catch {
    /* fall through to guest mode */
  }
  const guest = readGuestProgress();
  return {
    user: null,
    completed: guest.completed,
    activeQuest: guest.activeQuest ?? firstIncomplete(guest.completed),
    challenges: guest.challenges,
    activeChallenge: guest.activeChallenge ?? null,
    classroom: null,
    classrooms: [],
    streak: 0,
    bestStreak: 0,
  };
}

/** Save progress to the account (PUT) or to localStorage for guests. */
export async function persistProgress(
  user: PlayerUser | null,
  completed: string[],
  activeQuest: string | null,
  challenges: string[] = [],
  activeChallenge: string | null = null,
): Promise<void> {
  if (user) {
    try {
      await fetch("/api/progress", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed, activeQuest, challenges, activeChallenge }),
      });
    } catch {
      /* ignore network errors; the next save retries */
    }
  } else {
    writeGuestProgress(completed, activeQuest, challenges, activeChallenge);
  }
}

export { CHALLENGES };
