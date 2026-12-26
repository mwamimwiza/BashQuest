import { ALL_QUESTS } from "@/engine";
import { getDb } from "./db";

export interface Progress {
  completed: string[];
  activeQuest: string | null;
  xp: number;
}

const XP_BY_QUEST = new Map(ALL_QUESTS.map((q) => [q.id, q.xp]));
const VALID_IDS = new Set(XP_BY_QUEST.keys());

/** Keep only real quest ids, remove duplicates, and recompute XP on the server. */
export function sanitizeCompleted(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  for (const id of input) {
    if (typeof id === "string" && VALID_IDS.has(id)) seen.add(id);
  }
  return [...seen];
}

export function xpForCompleted(completed: string[]): number {
  return completed.reduce((sum, id) => sum + (XP_BY_QUEST.get(id) ?? 0), 0);
}

export function getProgress(userId: number): Progress {
  const row = getDb()
    .prepare("SELECT completed, active_quest FROM progress WHERE user_id = ?")
    .get(userId) as { completed: string; active_quest: string | null } | undefined;
  if (!row) return { completed: [], activeQuest: null, xp: 0 };
  let completed: string[] = [];
  try {
    completed = sanitizeCompleted(JSON.parse(row.completed));
  } catch {
    completed = [];
  }
  const activeQuest = row.active_quest && VALID_IDS.has(row.active_quest) ? row.active_quest : null;
  return { completed, activeQuest, xp: xpForCompleted(completed) };
}

export function saveProgress(userId: number, completedInput: unknown, activeInput: unknown): Progress {
  const completed = sanitizeCompleted(completedInput);
  const activeQuest =
    typeof activeInput === "string" && VALID_IDS.has(activeInput) ? activeInput : null;
  getDb()
    .prepare(
      `INSERT INTO progress (user_id, completed, active_quest, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         completed = excluded.completed,
         active_quest = excluded.active_quest,
         updated_at = excluded.updated_at`,
    )
    .run(userId, JSON.stringify(completed), activeQuest, Date.now());
  return { completed, activeQuest, xp: xpForCompleted(completed) };
}
