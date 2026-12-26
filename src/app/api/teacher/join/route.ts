import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import {
  createSession,
  isSecureRequest,
  setSessionCookie,
} from "@/lib/auth";
import { addNotification, getDb } from "@/lib/db";

/** A student joins a class with the class code and a display name. */
export async function POST(req: NextRequest) {
  let body: { code?: unknown; name?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";
  if (!code) {
    return NextResponse.json({ error: "Enter the class code." }, { status: 400 });
  }
  if (name.length < 2) {
    return NextResponse.json({ error: "Enter your name (at least 2 letters)." }, { status: 400 });
  }

  const db = getDb();
  const cls = db
    .prepare("SELECT id, name, teacher_id FROM classes WHERE code = ?")
    .get(code) as { id: number; name: string; teacher_id: number } | undefined;
  if (!cls) {
    return NextResponse.json({ error: "That class code is not valid." }, { status: 404 });
  }

  const taken = db
    .prepare(
      `SELECT u.id FROM class_members m JOIN users u ON u.id = m.user_id
       WHERE m.class_id = ? AND lower(u.name) = lower(?)`,
    )
    .get(cls.id, name);
  if (taken) {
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
      "INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, '', 'student', ?)",
    )
    .run(email, name, Date.now());
  const userId = Number(info.lastInsertRowid);
  db.prepare("INSERT INTO class_members (user_id, class_id, joined_at) VALUES (?, ?, ?)").run(
    userId,
    cls.id,
    Date.now(),
  );
  db.prepare("INSERT OR IGNORE INTO progress (user_id, completed, active_quest, updated_at) VALUES (?, '[]', NULL, ?)").run(
    userId,
    Date.now(),
  );
  addNotification(cls.teacher_id, "student", `${name} joined your class "${cls.name}".`);

  const { token, expiresAt } = createSession(userId);
  await setSessionCookie(token, expiresAt, isSecureRequest(req, req.nextUrl));

  return NextResponse.json(
    { user: { id: userId, email, name, role: "student" }, className: cls.name },
    { status: 201 },
  );
}
