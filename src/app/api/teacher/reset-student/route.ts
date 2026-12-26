import { NextRequest, NextResponse } from "next/server";
import { generatePassword, getCurrentUser, hashPassword } from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";

/** Teacher generates a new random password for a student in one of their classes. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher access only." }, { status: 403 });
  }
  let body: { userId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const studentId = Number(body.userId);
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.name, c.teacher_id
       FROM users u
       JOIN class_members m ON m.user_id = u.id
       JOIN classes c ON c.id = m.class_id
       WHERE u.id = ? AND u.role = 'student'`,
    )
    .get(studentId) as { id: number; name: string; teacher_id: number } | undefined;
  if (!row) return NextResponse.json({ error: "Student not found." }, { status: 404 });
  if (user.role === "teacher" && row.teacher_id !== user.id) {
    return NextResponse.json({ error: "This student is not in your class." }, { status: 403 });
  }

  const password = generatePassword();
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
    hashPassword(password),
    row.id,
  );
  db.prepare(
    "UPDATE reset_requests SET status = 'resolved', resolved_at = ?, resolved_by = ? WHERE user_id = ? AND status = 'pending'",
  ).run(Date.now(), user.id, row.id);
  addNotification(row.id, "password", "Your teacher generated a new password for you.");
  return NextResponse.json({ password, name: row.name });
}
