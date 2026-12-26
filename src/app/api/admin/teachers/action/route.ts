import { NextRequest, NextResponse } from "next/server";
import { generatePassword, getCurrentUser, hashPassword } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { logAudit } from "@/lib/audit";

/** Admin actions on a teacher: reset password or delete the account. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access only." }, { status: 403 });
  }
  let body: { id?: unknown; action?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const id = Number(body.id);
  const db = getDb();
  const teacher = db
    .prepare("SELECT id, name FROM users WHERE id = ? AND role = 'teacher'")
    .get(id) as { id: number; name: string } | undefined;
  if (!teacher) return NextResponse.json({ error: "Teacher not found." }, { status: 404 });

  if (body.action === "reset") {
    const password = generatePassword();
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      hashPassword(password),
      teacher.id,
    );
    db.prepare(
      "UPDATE reset_requests SET status = 'resolved', temp_password = ?, resolved_at = ?, resolved_by = ? WHERE user_id = ? AND status = 'pending'",
    ).run(password, Date.now(), user.id, teacher.id);
    logAudit("teacher.reset", `teacher=${teacher.name}`, user, req);
    return NextResponse.json({ password, name: teacher.name });
  }
  if (body.action === "delete") {
    db.prepare("DELETE FROM users WHERE id = ?").run(teacher.id);
    logAudit("teacher.delete", `teacher=${teacher.name}`, user, req);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
