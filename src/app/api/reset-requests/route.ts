import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { clientIp, rateLimit, tooMany } from "@/lib/rateLimit";

interface RequestRow {
  id: number;
  user_id: number;
  status: string;
  note: string;
  temp_password: string | null;
  created_at: number;
  resolved_at: number | null;
  userId: number;
  userName: string;
  userRole: string;
  className: string | null;
}

/** List reset requests: teachers see their students, admins see teacher requests. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "teacher" && user.role !== "admin")) {
    return NextResponse.json({ error: "Teacher or admin access only." }, { status: 403 });
  }
  const rows = getDb()
    .prepare(
      `SELECT r.id, r.user_id, r.status, r.note, r.temp_password, r.created_at, r.resolved_at,
              u.id AS userId, u.name AS userName, u.role AS userRole,
              c.name AS className, c.teacher_id AS teacherId
       FROM reset_requests r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN class_members m ON m.user_id = u.id
       LEFT JOIN classes c ON c.id = m.class_id
       ORDER BY r.id DESC LIMIT 100`,
    )
    .all() as (RequestRow & { teacherId: number | null })[];
  const filtered = rows.filter((r) =>
    user.role === "teacher"
      ? r.userRole === "student" && r.teacherId === user.id
      : r.userRole === "teacher",
  );
  return NextResponse.json({
    requests: filtered.map((r) => ({
      id: r.id,
      status: r.status,
      note: r.note,
      tempPassword: r.status === "resolved" ? r.temp_password : null,
      createdAt: r.created_at,
      resolvedAt: r.resolved_at,
      userId: r.userId,
      userName: r.userName,
      userRole: r.userRole,
      className: r.className,
    })),
  });
}

/** A user (or someone on their behalf) asks a teacher or admin for a password reset. */
export async function POST(req: NextRequest) {
  const limit = rateLimit(`reset:${clientIp(req)}`, 10, 10 * 60 * 1000);
  if (!limit.ok) return tooMany(limit.retryAfter);
  let body: { classCode?: unknown; name?: unknown; email?: unknown; note?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";
  const db = getDb();

  let target:
    | { id: number; name: string; role: string }
    | undefined;
  const current = await getCurrentUser();
  if (current) {
    target = { id: current.id, name: current.name, role: current.role };
  } else if (typeof body.classCode === "string" && typeof body.name === "string" && body.name.trim()) {
    target = db
      .prepare(
        `SELECT u.id, u.name, u.role FROM class_members m
         JOIN classes c ON c.id = m.class_id
         JOIN users u ON u.id = m.user_id
         WHERE c.code = ? AND lower(u.name) = lower(?)`,
      )
      .get(body.classCode.trim().toUpperCase(), body.name.trim()) as typeof target;
  } else if (typeof body.email === "string" && body.email.trim()) {
    target = db
      .prepare("SELECT id, name, role FROM users WHERE email = ?")
      .get(body.email.trim().toLowerCase()) as typeof target;
  }

  if (!target) {
    return NextResponse.json(
      { error: "We could not find that account. Check the details and try again." },
      { status: 404 },
    );
  }
  if (target.role === "admin") {
    return NextResponse.json(
      { error: "Admin passwords are changed with the server environment settings." },
      { status: 400 },
    );
  }

  let recipientId: number | null = null;
  let place = "";
  if (target.role === "student") {
    const row = db
      .prepare(
        `SELECT c.teacher_id, c.name FROM class_members m JOIN classes c ON c.id = m.class_id
         WHERE m.user_id = ?`,
      )
      .get(target.id) as { teacher_id: number; name: string } | undefined;
    if (row) {
      recipientId = row.teacher_id;
      place = ` in class "${row.name}"`;
    }
  } else {
    const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get() as
      | { id: number }
      | undefined;
    if (admin) recipientId = admin.id;
  }
  if (!recipientId) {
    return NextResponse.json(
      { error: "This account is not in a class yet. Ask your teacher or admin for help." },
      { status: 400 },
    );
  }

  const existing = db
    .prepare("SELECT id FROM reset_requests WHERE user_id = ? AND status = 'pending'")
    .get(target.id);
  if (!existing) {
    db.prepare("INSERT INTO reset_requests (user_id, status, note, created_at) VALUES (?, 'pending', ?, ?)").run(
      target.id,
      note,
      Date.now(),
    );
    addNotification(
      recipientId,
      "reset",
      `${target.name} asked for a password reset${place}.${note ? ` Note: ${note}` : ""}`,
    );
    logAudit("reset.request", `${target.role}=${target.name}${place}`, null, req);
  }
  return NextResponse.json({
    ok: true,
    message: "Request sent. Your teacher or admin will see it and give you a new password.",
  });
}
