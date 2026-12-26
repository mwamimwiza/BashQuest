import { NextRequest, NextResponse } from "next/server";
import { canManageClass, getCurrentUser, isClassOwner } from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { listCoTeachers, loadClassRow } from "@/lib/classes";

/** List co-teachers of a class (owner, co-teacher or admin). */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const classId = Number(req.nextUrl.searchParams.get("classId"));
  const cls = loadClassRow(classId);
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!canManageClass(user, cls)) {
    return NextResponse.json({ error: "Not your class." }, { status: 403 });
  }
  return NextResponse.json({
    owner: { id: cls.teacher_id, name: cls.teacherName, email: cls.teacherEmail },
    coTeachers: listCoTeachers(cls.id),
  });
}

/** Add a co-teacher by email. Only the owner or an admin can do this. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  let body: { classId?: unknown; email?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const cls = loadClassRow(Number(body.classId));
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!isClassOwner(user, cls)) {
    return NextResponse.json(
      { error: "Only the class owner or an admin can add co-teachers." },
      { status: 403 },
    );
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email) return NextResponse.json({ error: "Enter the teacher email." }, { status: 400 });
  const db = getDb();
  const teacher = db
    .prepare("SELECT id, name, email FROM users WHERE email = ? AND role = 'teacher'")
    .get(email) as { id: number; name: string; email: string } | undefined;
  if (!teacher) {
    return NextResponse.json({ error: "No teacher account with that email." }, { status: 404 });
  }
  if (teacher.id === cls.teacher_id) {
    return NextResponse.json({ error: "That teacher already owns this class." }, { status: 400 });
  }
  const exists = db
    .prepare("SELECT 1 FROM class_teachers WHERE class_id = ? AND user_id = ?")
    .get(cls.id, teacher.id);
  if (exists) {
    return NextResponse.json({ error: "That teacher is already a co-teacher." }, { status: 409 });
  }
  db.prepare("INSERT INTO class_teachers (class_id, user_id, created_at) VALUES (?, ?, ?)").run(
    cls.id,
    teacher.id,
    Date.now(),
  );
  addNotification(
    teacher.id,
    "class",
    `${user.name} added you as a co-teacher of class "${cls.name}" (code ${cls.code}).`,
  );
  logAudit("class.co-teacher.add", `class=${cls.name} co-teacher=${teacher.email}`, user, req);
  return NextResponse.json(
    { ok: true, coTeachers: listCoTeachers(cls.id) },
    { status: 201 },
  );
}

/** Remove a co-teacher. */
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  const classId = Number(req.nextUrl.searchParams.get("classId"));
  const userId = Number(req.nextUrl.searchParams.get("userId"));
  const cls = loadClassRow(classId);
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  if (!isClassOwner(user, cls)) {
    return NextResponse.json(
      { error: "Only the class owner or an admin can remove co-teachers." },
      { status: 403 },
    );
  }
  getDb()
    .prepare("DELETE FROM class_teachers WHERE class_id = ? AND user_id = ?")
    .run(cls.id, userId);
  logAudit("class.co-teacher.remove", `class=${cls.name} userId=${userId}`, user, req);
  return NextResponse.json({ ok: true, coTeachers: listCoTeachers(cls.id) });
}
