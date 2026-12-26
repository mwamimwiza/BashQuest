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

/** Custom teacher quests of the classes a student belongs to: numeric id -> XP. */
export function customQuestXp(userId: number): Map<number, number> {
  try {
    const rows = getDb()
      .prepare(
        `SELECT q.id, q.xp FROM custom_quests q
         WHERE q.class_id IN (SELECT class_id FROM class_members WHERE user_id = ?)`,
      )
      .all(userId) as { id: number; xp: number }[];
    return new Map(rows.map((r) => [r.id, r.xp]));
  } catch {
    return new Map();
  }
}

function isCustomId(id: string, custom: Map<number, number>): boolean {
  const m = /^cq:(\d+)$/.exec(id);
  return !!m && custom.has(Number(m[1]));
}

/** Keep only real quest ids (built-in quests and allowed custom quests), remove duplicates. */
export function sanitizeCompleted(input: unknown, custom: Map<number, number> = new Map()): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  for (const id of input) {
    if (typeof id !== "string") continue;
    if (VALID_QUESTS.has(id) || isCustomId(id, custom)) seen.add(id);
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

export function xpForCompleted(
  completed: string[],
  custom: Map<number, number> = new Map(),
): number {
  return completed.reduce((sum, id) => {
    if (XP_BY_QUEST.has(id)) return sum + (XP_BY_QUEST.get(id) ?? 0);
    const m = /^cq:(\d+)$/.exec(id);
    return m ? sum + (custom.get(Number(m[1])) ?? 0) : sum;
  }, 0);
}

export function challengeXpFor(challenges: string[]): number {
  return challenges.reduce((sum, id) => sum + (XP_BY_CHALLENGE.get(id) ?? 0), 0);
}

function rowToProgress(
  row: {
    completed: string;
    active_quest: string | null;
    challenges: string;
    active_challenge: string | null;
    streak: number;
    best_streak: number;
    last_active: number;
  },
  custom: Map<number, number>,
): Progress {
  let completed: string[] = [];
  let challenges: string[] = [];
  try {
    completed = sanitizeCompleted(JSON.parse(row.completed), custom);
  } catch {
    completed = [];
  }
  try {
    challenges = sanitizeChallenges(JSON.parse(row.challenges || "[]"));
  } catch {
    challenges = [];
  }
  const activeQuest =
    row.active_quest && (VALID_QUESTS.has(row.active_quest) || isCustomId(row.active_quest, custom))
      ? row.active_quest
      : null;
  const activeChallenge =
    row.active_challenge && VALID_CHALLENGES.has(row.active_challenge)
      ? row.active_challenge
      : null;
  return {
    completed,
    activeQuest,
    challenges,
    activeChallenge,
    xp: xpForCompleted(completed, custom),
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
  return row ? rowToProgress(row, customQuestXp(userId)) : { ...EMPTY };
}

export interface SaveInput {
  completed?: unknown;
  activeQuest?: unknown;
  challenges?: unknown;
  activeChallenge?: unknown;
}

export function saveProgress(userId: number, input: SaveInput): Progress {
  const db = getDb();
  const custom = customQuestXp(userId);
  const prev = getProgress(userId);
  const completed = sanitizeCompleted(input.completed, custom);
  const challenges = sanitizeChallenges(input.challenges);
  const activeQuest =
    typeof input.activeQuest === "string" &&
    (VALID_QUESTS.has(input.activeQuest) || isCustomId(input.activeQuest, custom))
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
    xp: xpForCompleted(completed, custom),
    challengeXp: challengeXpFor(challenges),
    streak,
    bestStreak,
    lastActive: Date.now(),
  };
}

export { getQuest, getChallenge };
