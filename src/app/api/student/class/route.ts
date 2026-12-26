import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, getStudentClass } from "@/lib/auth";
import { getDb } from "@/lib/db";

/** Switch the active class of a signed-in student. */
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Student access only." }, { status: 403 });
  }
  let body: { classId?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const classId = Number(body.classId);
  if (!Number.isInteger(classId)) {
    return NextResponse.json({ error: "Choose a class." }, { status: 400 });
  }
  const db = getDb();
  const member = db
    .prepare("SELECT 1 FROM class_members WHERE user_id = ? AND class_id = ?")
    .get(user.id, classId);
  if (!member) {
    return NextResponse.json({ error: "You are not in that class." }, { status: 403 });
  }
  db.prepare("UPDATE users SET active_class_id = ? WHERE id = ?").run(classId, user.id);
  return NextResponse.json({ ok: true, classroom: getStudentClass(user) });
}
