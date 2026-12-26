import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { canAccessStudent } from "@/lib/classes";
import { getQuest } from "@/engine";

function questAllowed(studentId: number, questId: string): boolean {
  if (questId === "general") return true;
  if (getQuest(questId)) return true;
  const m = /^cq:(\d+)$/.exec(questId);
  if (!m) return false;
  const row = getDb()
    .prepare(
      `SELECT 1 FROM custom_quests q
       WHERE q.id = ? AND q.class_id IN (SELECT class_id FROM class_members WHERE user_id = ?)`,
    )
    .get(Number(m[1]), studentId);
  return !!row;
}

/** Teacher view: a student's notes and feedback already given. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const studentId = Number(req.nextUrl.searchParams.get("studentId"));
  if (!Number.isInteger(studentId)) {
    return NextResponse.json({ error: "Missing student id." }, { status: 400 });
  }
  if (!canAccessStudent(user, studentId)) {
    return NextResponse.json({ error: "Not your student." }, { status: 403 });
  }
  const db = getDb();
  const student = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'student'").get(studentId) as
    | { id: number; name: string }
    | undefined;
  if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });
  const notes = db
    .prepare(
      "SELECT quest_id AS questId, note, updated_at AS updatedAt FROM quest_notes WHERE user_id = ? ORDER BY updated_at DESC",
    )
    .all(studentId);
  const feedback = db
    .prepare(
      `SELECT f.id, f.quest_id AS questId, f.text, f.created_at AS createdAt, u.name AS teacherName
       FROM feedback f LEFT JOIN users u ON u.id = f.teacher_id
       WHERE f.user_id = ? ORDER BY f.id DESC`,
    )
    .all(studentId);
  return NextResponse.json({ student, notes, feedback });
}

/** Teacher gives feedback to a student on one quest (or 'general'). */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  let body: { studentId?: unknown; questId?: unknown; text?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const studentId = Number(body.studentId);
  if (!Number.isInteger(studentId)) {
    return NextResponse.json({ error: "Missing student id." }, { status: 400 });
  }
  if (!canAccessStudent(user, studentId)) {
    return NextResponse.json({ error: "Not your student." }, { status: 403 });
  }
  const questId = typeof body.questId === "string" && body.questId.trim() ? body.questId.trim() : "general";
  if (!/^[A-Za-z0-9:_-]{1,40}$/.test(questId) || !questAllowed(studentId, questId)) {
    return NextResponse.json({ error: "Invalid quest." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 1000) : "";
  if (text.length < 2) {
    return NextResponse.json({ error: "Write a feedback message first." }, { status: 400 });
  }
  const db = getDb();
  const info = db
    .prepare("INSERT INTO feedback (teacher_id, user_id, quest_id, text, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(user.id, studentId, questId, text, Date.now());
  addNotification(studentId, "feedback", `New feedback from ${user.name} on ${questId === "general" ? "your work" : `quest ${questId}`}.`);
  logAudit("feedback.add", `studentId=${studentId} quest=${questId}`, user, req);
  return NextResponse.json(
    {
      feedback: {
        id: Number(info.lastInsertRowid),
        questId,
        text,
        createdAt: Date.now(),
        teacherName: user.name,
      },
    },
    { status: 201 },
  );
}
