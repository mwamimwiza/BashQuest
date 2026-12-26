import { NextRequest, NextResponse } from "next/server";
import { canManageClass, getCurrentUser } from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { classMembers, loadClassRow } from "@/lib/classes";

async function guard(req: NextRequest, classId: number) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return { error: NextResponse.json({ error: "Teacher access only." }, { status: 403 }) };
  }
  const cls = loadClassRow(classId);
  if (!cls) return { error: NextResponse.json({ error: "Class not found." }, { status: 404 }) };
  if (!canManageClass(user, cls)) {
    return { error: NextResponse.json({ error: "Not your class." }, { status: 403 }) };
  }
  return { user, cls };
}

function fmtDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  const classId = Number(req.nextUrl.searchParams.get("classId"));
  if (!Number.isInteger(classId)) {
    return NextResponse.json({ error: "Missing class id." }, { status: 400 });
  }
  const g = await guard(req, classId);
  if ("error" in g) return g.error;
  const db = getDb();
  const total = (
    db.prepare("SELECT COUNT(*) AS n FROM class_members WHERE class_id = ?").get(classId) as {
      n: number;
    }
  ).n;
  const rows = db
    .prepare(
      `SELECT a.id, a.title, a.instructions, a.due_at AS dueAt, a.created_at AS createdAt,
              (SELECT COUNT(*) FROM assignment_done d WHERE d.assignment_id = a.id) AS doneCount
       FROM assignments a WHERE a.class_id = ? ORDER BY a.due_at, a.id`,
    )
    .all(classId) as {
    id: number;
    title: string;
    instructions: string;
    dueAt: number;
    createdAt: number;
    doneCount: number;
  }[];
  return NextResponse.json({
    totalStudents: total,
    assignments: rows.map((r) => ({ ...r, overdue: r.dueAt < Date.now() })),
  });
}

export async function POST(req: NextRequest) {
  let body: { classId?: unknown; title?: unknown; instructions?: unknown; dueAt?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const classId = Number(body.classId);
  if (!Number.isInteger(classId)) {
    return NextResponse.json({ error: "Missing class id." }, { status: 400 });
  }
  const g = await guard(req, classId);
  if ("error" in g) return g.error;

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";
  if (title.length < 2) {
    return NextResponse.json({ error: "Enter an assignment title (at least 2 letters)." }, { status: 400 });
  }
  const instructions =
    typeof body.instructions === "string" ? body.instructions.trim().slice(0, 1000) : "";
  const dueAt = Number(body.dueAt);
  if (!Number.isFinite(dueAt) || dueAt <= 0) {
    return NextResponse.json({ error: "Choose a valid due date." }, { status: 400 });
  }

  const db = getDb();
  const info = db
    .prepare(
      "INSERT INTO assignments (class_id, title, instructions, due_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(classId, title, instructions, dueAt, g.user.id, Date.now());
  const id = Number(info.lastInsertRowid);

  const members = classMembers(classId);
  for (const m of members) {
    addNotification(
      m.id,
      "assignment",
      `New assignment in "${g.cls.name}": "${title}" (due ${fmtDay(dueAt)}).`,
    );
  }
  logAudit("assignment.create", `class=${g.cls.name} assignment=${title} due=${fmtDay(dueAt)}`, g.user, req);

  return NextResponse.json(
    { assignment: { id, classId, title, instructions, dueAt, doneCount: 0 } },
    { status: 201 },
  );
}

export async function DELETE(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Missing assignment id." }, { status: 400 });
  }
  const row = getDb()
    .prepare("SELECT id, class_id, title FROM assignments WHERE id = ?")
    .get(id) as { id: number; class_id: number; title: string } | undefined;
  if (!row) return NextResponse.json({ error: "Assignment not found." }, { status: 404 });
  const g = await guard(req, row.class_id);
  if ("error" in g) return g.error;
  getDb().prepare("DELETE FROM assignments WHERE id = ?").run(id);
  logAudit("assignment.delete", `class=${g.cls.name} assignment=${row.title}`, g.user, req);
  return NextResponse.json({ ok: true });
}
