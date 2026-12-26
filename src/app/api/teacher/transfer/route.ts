import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isClassOwner } from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { loadClassRow } from "@/lib/classes";

/** Move a class to another teacher (new owner). Owner or admin only. */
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
      { error: "Only the class owner or an admin can move a class." },
      { status: 403 },
    );
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email) return NextResponse.json({ error: "Choose the teacher who gets the class." }, { status: 400 });
  const db = getDb();
  const target = db
    .prepare("SELECT id, name, email FROM users WHERE email = ? AND role = 'teacher'")
    .get(email) as { id: number; name: string; email: string } | undefined;
  if (!target) {
    return NextResponse.json({ error: "No teacher account with that email." }, { status: 404 });
  }
  if (target.id === cls.teacher_id) {
    return NextResponse.json({ error: "That teacher already owns this class." }, { status: 400 });
  }
  db.prepare("UPDATE classes SET teacher_id = ? WHERE id = ?").run(target.id, cls.id);
  db.prepare("DELETE FROM class_teachers WHERE class_id = ? AND user_id = ?").run(cls.id, target.id);
  addNotification(
    target.id,
    "class",
    `Class "${cls.name}" (code ${cls.code}) was moved to you by ${user.name}. You are now the owner.`,
  );
  if (cls.teacher_id !== user.id && user.role !== "admin") {
    /* admin moved it */
  }
  if (cls.teacher_id !== target.id) {
    addNotification(
      cls.teacher_id,
      "class",
      `Class "${cls.name}" (code ${cls.code}) was moved to ${target.name} (${target.email}).`,
    );
  }
  logAudit(
    "class.transfer",
    `class=${cls.name} (${cls.code}) from ${cls.teacherEmail} to ${target.email}`,
    user,
    req,
  );
  return NextResponse.json({
    ok: true,
    message: `"${cls.name}" is now owned by ${target.name}.`,
  });
}
