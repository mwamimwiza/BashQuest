import { NextRequest, NextResponse } from "next/server";
import { generatePassword, getCurrentUser, hashPassword } from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { canAccessStudent } from "@/lib/classes";

/** Approve (generate a new password) or reject a pending reset request. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher or admin access only." }, { status: 403 });
  }
  let body: { id?: unknown; action?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const action = body.action === "approve" ? "approve" : body.action === "reject" ? "reject" : "";
  if (!action) return NextResponse.json({ error: "Unknown action." }, { status: 400 });

  const db = getDb();
  const row = db
    .prepare(
      `SELECT r.id, r.user_id, r.status, u.name AS userName, u.role AS userRole,
              c.teacher_id AS teacherId
       FROM reset_requests r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN class_members m ON m.user_id = u.id
       LEFT JOIN classes c ON c.id = m.class_id
       WHERE r.id = ?`,
    )
    .get(Number(body.id)) as
    | {
        id: number;
        user_id: number;
        status: string;
        userName: string;
        userRole: string;
        teacherId: number | null;
      }
    | undefined;
  if (!row) return NextResponse.json({ error: "Request not found." }, { status: 404 });
  if (row.status !== "pending") {
    return NextResponse.json({ error: "This request is already closed." }, { status: 409 });
  }

  if (user.role === "teacher") {
    if (row.userRole !== "student" || !canAccessStudent(user, row.user_id)) {
      return NextResponse.json({ error: "This request is not for your student." }, { status: 403 });
    }
  } else if (row.userRole !== "teacher") {
    return NextResponse.json({ error: "Admins handle teacher requests only." }, { status: 403 });
  }

  if (action === "reject") {
    db.prepare("UPDATE reset_requests SET status = 'rejected', resolved_at = ?, resolved_by = ? WHERE id = ?").run(
      Date.now(),
      user.id,
      row.id,
    );
    addNotification(
      row.user_id,
      "password",
      "Your password reset request was rejected. Ask your teacher or admin for help.",
    );
    logAudit("reset.reject", `user=${row.userName}`, user, req);
    return NextResponse.json({ ok: true, status: "rejected" });
  }

  const password = generatePassword();
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
    hashPassword(password),
    row.user_id,
  );
  db.prepare(
    "UPDATE reset_requests SET status = 'resolved', temp_password = ?, resolved_at = ?, resolved_by = ? WHERE id = ?",
  ).run(password, Date.now(), user.id, row.id);
  addNotification(
    row.user_id,
    "password",
    `Your password was reset. Ask ${user.name} for the new password, then change it in Settings.`,
  );
  logAudit("reset.approve", `user=${row.userName}`, user, req);
  return NextResponse.json({ ok: true, status: "resolved", password, name: row.userName });
}
