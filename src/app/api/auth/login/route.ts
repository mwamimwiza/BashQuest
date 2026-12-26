import { NextRequest, NextResponse } from "next/server";
import {
  createSession,
  isSecureRequest,
  setSessionCookie,
  verifyPassword,
  type Role,
} from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  let body: {
    email?: unknown;
    password?: unknown;
    classCode?: unknown;
    name?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const password = typeof body.password === "string" ? body.password : "";
  const db = getDb();

  let row:
    | { id: number; email: string; name: string; password_hash: string; role: Role }
    | undefined;

  if (typeof body.email === "string" && body.email.trim()) {
    // Teacher, admin or older email-based account.
    const email = body.email.trim().toLowerCase();
    if (!password) {
      return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
    }
    row = db
      .prepare("SELECT id, email, name, password_hash, role FROM users WHERE email = ?")
      .get(email) as typeof row;
    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json({ error: "Wrong email or password." }, { status: 401 });
    }
  } else {
    // Student login: class code + name + password.
    const code = typeof body.classCode === "string" ? body.classCode.trim().toUpperCase() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!code || !name || !password) {
      return NextResponse.json(
        { error: "Enter your class code, name and password." },
        { status: 400 },
      );
    }
    row = db
      .prepare(
        `SELECT u.id, u.email, u.name, u.password_hash, u.role
         FROM class_members m
         JOIN classes c ON c.id = m.class_id
         JOIN users u ON u.id = m.user_id
         WHERE c.code = ? AND lower(u.name) = lower(?)`,
      )
      .get(code, name) as typeof row;
    if (!row) {
      return NextResponse.json(
        { error: "No student with that name in this class." },
        { status: 401 },
      );
    }
    if (!row.password_hash) {
      return NextResponse.json(
        {
          error:
            "This student has no password yet. Ask your teacher to generate a new password, then sign in with it.",
        },
        { status: 401 },
      );
    }
    if (!verifyPassword(password, row.password_hash)) {
      return NextResponse.json({ error: "Wrong password." }, { status: 401 });
    }
  }

  const { token, expiresAt } = createSession(row.id);
  await setSessionCookie(token, expiresAt, isSecureRequest(req, req.nextUrl));

  return NextResponse.json({
    user: { id: row.id, email: row.email, name: row.name, role: row.role },
  });
}
