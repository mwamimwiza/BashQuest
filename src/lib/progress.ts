import { ALL_QUESTS, CHALLENGES, getChallenge, getQuest } from "@/engine";
import { getDb } from "./db";

export interface Progress {
  completed: string[];
  activeQuest: string | null;
  challenges: string[];
  activeChallenge: string | null;
  xp: number;
  challengeXp: number;
  streak: number;
  bestStreak: number;
  lastActive: number;
}

const XP_BY_QUEST = new Map(ALL_QUESTS.map((q) => [q.id, q.xp]));
const VALID_QUESTS = new Set(XP_BY_QUEST.keys());
const XP_BY_CHALLENGE = new Map(CHALLENGES.map((c) => [c.id, c.xp]));
const VALID_CHALLENGES = new Set(XP_BY_CHALLENGE.keys());

const EMPTY: Progress = {
  completed: [],
  activeQuest: null,
  challenges: [],
  activeChallenge: null,
  xp: 0,
  challengeXp: 0,
  streak: 0,
  bestStreak: 0,
  lastActive: 0,
};

/** Keep only real quest ids, remove duplicates. */
export function sanitizeCompleted(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  for (const id of input) {
    if (typeof id === "string" && VALID_QUESTS.has(id)) seen.add(id);
  }
  return [...seen];
}

export function sanitizeChallenges(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  for (const id of input) {
    if (typeof id === "string" && VALID_CHALLENGES.has(id)) seen.add(id);
  }
  return [...seen];
}

export function xpForCompleted(completed: string[]): number {
  return completed.reduce((sum, id) => sum + (XP_BY_QUEST.get(id) ?? 0), 0);
}

export function challengeXpFor(challenges: string[]): number {
  return challenges.reduce((sum, id) => sum + (XP_BY_CHALLENGE.get(id) ?? 0), 0);
}

function rowToProgress(row: {
  completed: string;
  active_quest: string | null;
  challenges: string;
  active_challenge: string | null;
  streak: number;
  best_streak: number;
  last_active: number;
}): Progress {
  let completed: string[] = [];
  let challenges: string[] = [];
  try {
    completed = sanitizeCompleted(JSON.parse(row.completed));
  } catch {
    completed = [];
  }
  try {
    challenges = sanitizeChallenges(JSON.parse(row.challenges || "[]"));
  } catch {
    challenges = [];
  }
  const activeQuest =
    row.active_quest && VALID_QUESTS.has(row.active_quest) ? row.active_quest : null;
  const activeChallenge =
    row.active_challenge && VALID_CHALLENGES.has(row.active_challenge)
      ? row.active_challenge
      : null;
  return {
    completed,
    activeQuest,
    challenges,
    activeChallenge,
    xp: xpForCompleted(completed),
    challengeXp: challengeXpFor(challenges),
    streak: row.streak ?? 0,
    bestStreak: row.best_streak ?? 0,
    lastActive: row.last_active ?? 0,
  };
}

export function getProgress(userId: number): Progress {
  const row = getDb()
    .prepare(
      `SELECT completed, active_quest, challenges, active_challenge, streak, best_streak, last_active
       FROM progress WHERE user_id = ?`,
    )
    .get(userId) as
    | {
        completed: string;
        active_quest: string | null;
        challenges: string;
        active_challenge: string | null;
        streak: number;
        best_streak: number;
        last_active: number;
      }
    | undefined;
  return row ? rowToProgress(row) : { ...EMPTY };
}

export interface SaveInput {
  completed?: unknown;
  activeQuest?: unknown;
  challenges?: unknown;
  activeChallenge?: unknown;
}

export function saveProgress(userId: number, input: SaveInput): Progress {
  const db = getDb();
  const prev = getProgress(userId);
  const completed = sanitizeCompleted(input.completed);
  const challenges = sanitizeChallenges(input.challenges);
  const activeQuest =
    typeof input.activeQuest === "string" && VALID_QUESTS.has(input.activeQuest)
      ? input.activeQuest
      : null;
  const activeChallenge =
    typeof input.activeChallenge === "string" && VALID_CHALLENGES.has(input.activeChallenge)
      ? input.activeChallenge
      : null;

  // Streak: count consecutive days with any saved activity.
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const row = db.prepare("SELECT last_day FROM progress WHERE user_id = ?").get(userId) as
    | { last_day: string }
    | undefined;
  const lastDay = row?.last_day || "";
  let streak = prev.streak;
  let bestStreak = prev.bestStreak;
  if (lastDay !== today) {
    if (lastDay === yesterday) streak = Math.max(1, streak) + 1;
    else streak = 1;
    if (streak > bestStreak) bestStreak = streak;
  } else if (streak === 0) {
    streak = 1;
    if (streak > bestStreak) bestStreak = streak;
  }

  db.prepare(
    `INSERT INTO progress (user_id, completed, active_quest, challenges, active_challenge, streak, best_streak, last_day, last_active, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       completed = excluded.completed,
       active_quest = excluded.active_quest,
       challenges = excluded.challenges,
       active_challenge = excluded.active_challenge,
       streak = excluded.streak,
       best_streak = excluded.best_streak,
       last_day = excluded.last_day,
       last_active = excluded.last_active,
       updated_at = excluded.updated_at`,
  ).run(
    userId,
    JSON.stringify(completed),
    activeQuest,
    JSON.stringify(challenges),
    activeChallenge,
    streak,
    bestStreak,
    today,
    Date.now(),
    Date.now(),
  );

  return {
    completed,
    activeQuest,
    challenges,
    activeChallenge,
    xp: xpForCompleted(completed),
    challengeXp: challengeXpFor(challenges),
    streak,
    bestStreak,
    lastActive: Date.now(),
  };
}

export { getQuest, getChallenge };
