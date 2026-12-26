import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import {
  createSession,
  getCurrentUser,
  isSecureRequest,
  setSessionCookie,
} from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { clientIp, rateLimit, tooMany } from "@/lib/rateLimit";
import {
  classMembers,
  isClassMember,
  loadClassRow,
  parseChapters,
} from "@/lib/classes";

/**
 * A student joins a class with the class code and a display name.
 * A signed-in student can add another class with only the class code.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const limit = rateLimit(`join:${ip}`, 30, 60 * 1000);
  if (!limit.ok) return tooMany(limit.retryAfter);

  let body: { code?: unknown; name?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!code) {
    return NextResponse.json({ error: "Enter the class code." }, { status: 400 });
  }

  const db = getDb();
  const cls = loadClassRow(
    ((db.prepare("SELECT id FROM classes WHERE code = ?").get(code) as { id: number } | undefined)
      ?.id ?? -1),
  );
  if (!cls) {
    return NextResponse.json({ error: "That class code is not valid." }, { status: 404 });
  }
  const current = await getCurrentUser();

  if (current?.role === "student") {
    // Add another class to the same student account.
    const already = isClassMember(current.id, cls.id);
    if (!already) {
      const taken = db
        .prepare(
          `SELECT u.id FROM class_members m JOIN users u ON u.id = m.user_id
           WHERE m.class_id = ? AND lower(u.name) = lower(?) AND u.id != ?`,
        )
        .get(cls.id, current.name, current.id);
      if (taken) {
        return NextResponse.json(
          { error: "That name is already used in this class." },
          { status: 409 },
        );
      }
      db.prepare("INSERT INTO class_members (user_id, class_id, joined_at) VALUES (?, ?, ?)").run(
        current.id,
        cls.id,
        Date.now(),
      );
      addNotification(cls.teacher_id, "student", `${current.name} joined your class "${cls.name}".`);
      logAudit("class.join", `class=${cls.name} (${cls.code}) student=${current.name}`, current, req);
    }
    db.prepare("UPDATE users SET active_class_id = ? WHERE id = ?").run(cls.id, current.id);
    return NextResponse.json(
      {
        ok: true,
        already,
        user: { id: current.id, email: current.email, name: current.name, role: "student" },
        className: cls.name,
        classId: cls.id,
        chapters: parseChapters(cls.chapters),
      },
      { status: already ? 200 : 201 },
    );
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";
  if (name.length < 2) {
    return NextResponse.json({ error: "Enter your name (at least 2 letters)." }, { status: 400 });
  }

  const members = classMembers(cls.id);
  if (members.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
    return NextResponse.json(
      {
        error:
          "That name is already used in this class. Sign in with it, or ask your teacher to reset its password.",
      },
      { status: 409 },
    );
  }

  const email = `student-${randomUUID()}@student.local`;
  const info = db
    .prepare(
      "INSERT INTO users (email, name, password_hash, role, created_at, active_class_id) VALUES (?, ?, '', 'student', ?, ?)",
    )
    .run(email, name, Date.now(), cls.id);
  const userId = Number(info.lastInsertRowid);
  db.prepare("INSERT INTO class_members (user_id, class_id, joined_at) VALUES (?, ?, ?)").run(
    userId,
    cls.id,
    Date.now(),
  );
  db.prepare(
    "INSERT OR IGNORE INTO progress (user_id, completed, active_quest, updated_at) VALUES (?, '[]', NULL, ?)",
  ).run(userId, Date.now());
  addNotification(cls.teacher_id, "student", `${name} joined your class "${cls.name}".`);
  logAudit("class.join", `class=${cls.name} (${cls.code}) student=${name}`, { id: userId, email }, req);

  const { token, expiresAt } = createSession(userId);
  await setSessionCookie(token, expiresAt, isSecureRequest(req, req.nextUrl));

  return NextResponse.json(
    { user: { id: userId, email, name, role: "student" }, className: cls.name, classId: cls.id },
    { status: 201 },
  );
}
