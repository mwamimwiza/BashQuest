import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, getStudentClass } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isClassMember } from "@/lib/classes";

/** Student to-do list: assignments of the active class with done state. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student access only." }, { status: 403 });
  }
  const cls = getStudentClass(user);
  if (!cls) return NextResponse.json({ assignments: [], className: null });
  const rows = getDb()
    .prepare(
      `SELECT a.id, a.title, a.instructions, a.due_at AS dueAt, a.created_at AS createdAt,
              d.done_at AS doneAt
       FROM assignments a
       LEFT JOIN assignment_done d ON d.assignment_id = a.id AND d.user_id = ?
       WHERE a.class_id = ?
       ORDER BY a.due_at, a.id`,
    )
    .all(user.id, cls.id) as {
    id: number;
    title: string;
    instructions: string;
    dueAt: number;
    createdAt: number;
    doneAt: number | null;
  }[];
  const now = Date.now();
  return NextResponse.json({
    className: cls.name,
    classId: cls.id,
    assignments: rows.map((r) => ({
      ...r,
      done: r.doneAt !== null,
      overdue: r.doneAt === null && r.dueAt < now,
    })),
  });
}

/** Mark an assignment done or not done. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student access only." }, { status: 403 });
  }
  let body: { id?: unknown; done?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const id = Number(body.id);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Missing assignment id." }, { status: 400 });
  }
  const db = getDb();
  const row = db.prepare("SELECT class_id FROM assignments WHERE id = ?").get(id) as
    | { class_id: number }
    | undefined;
  if (!row || !isClassMember(user.id, row.class_id)) {
    return NextResponse.json({ error: "Assignment not found." }, { status: 404 });
  }
  if (body.done === false) {
    db.prepare("DELETE FROM assignment_done WHERE assignment_id = ? AND user_id = ?").run(
      id,
      user.id,
    );
    return NextResponse.json({ ok: true, done: false });
  }
  db.prepare(
    "INSERT OR REPLACE INTO assignment_done (assignment_id, user_id, done_at) VALUES (?, ?, ?)",
  ).run(id, user.id, Date.now());
  return NextResponse.json({ ok: true, done: true });
}
