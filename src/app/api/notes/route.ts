import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const QUEST_RE = /^[A-Za-z0-9:_-]{1,40}$/;

/** Notes of the signed-in user and teacher feedback about them. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const questId = req.nextUrl.searchParams.get("questId") || "";
  const db = getDb();
  const notes = (
    questId
      ? db
          .prepare(
            "SELECT quest_id AS questId, note, updated_at AS updatedAt FROM quest_notes WHERE user_id = ? AND quest_id = ?",
          )
          .all(user.id, questId)
      : db
          .prepare(
            "SELECT quest_id AS questId, note, updated_at AS updatedAt FROM quest_notes WHERE user_id = ? ORDER BY updated_at DESC",
          )
          .all(user.id)
  ) as { questId: string; note: string; updatedAt: number }[];
  const feedback = (
    questId
      ? db
          .prepare(
            `SELECT f.id, f.quest_id AS questId, f.text, f.created_at AS createdAt, u.name AS teacherName
             FROM feedback f LEFT JOIN users u ON u.id = f.teacher_id
             WHERE f.user_id = ? AND f.quest_id = ? ORDER BY f.id DESC`,
          )
          .all(user.id, questId)
      : db
          .prepare(
            `SELECT f.id, f.quest_id AS questId, f.text, f.created_at AS createdAt, u.name AS teacherName
             FROM feedback f LEFT JOIN users u ON u.id = f.teacher_id
             WHERE f.user_id = ? ORDER BY f.id DESC LIMIT 100`,
          )
          .all(user.id)
  ) as { id: number; questId: string; text: string; createdAt: number; teacherName: string | null }[];
  return NextResponse.json({ notes, feedback });
}

/** Save (or clear) the note of the signed-in user for one quest. */
export async function PUT(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  let body: { questId?: unknown; note?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const questId = typeof body.questId === "string" ? body.questId.trim() : "";
  if (!QUEST_RE.test(questId)) {
    return NextResponse.json({ error: "Invalid quest id." }, { status: 400 });
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 2000) : "";
  const db = getDb();
  if (!note) {
    db.prepare("DELETE FROM quest_notes WHERE user_id = ? AND quest_id = ?").run(user.id, questId);
    return NextResponse.json({ ok: true, note: "" });
  }
  db.prepare(
    `INSERT INTO quest_notes (user_id, quest_id, note, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, quest_id) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`,
  ).run(user.id, questId, note, Date.now());
  return NextResponse.json({ ok: true, note, updatedAt: Date.now() });
}
