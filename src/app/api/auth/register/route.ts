import { NextRequest, NextResponse } from "next/server";
import { createSession, hashPassword, setSessionCookie } from "@/lib/auth";
import { getDb } from "@/lib/db";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  let body: { email?: unknown; name?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const rawName = typeof body.name === "string" ? body.name.trim() : "";
  const name = (rawName || email.split("@")[0] || "player").slice(0, 40);

  if (!EMAIL_RE.test(email) || email.length > 200) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
  }

  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  let userId: number;
  try {
    const info = db
      .prepare("INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)")
      .run(email, name, hashPassword(password), Date.now());
    userId = Number(info.lastInsertRowid);
  } catch {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  db.prepare("INSERT INTO progress (user_id, completed, active_quest, updated_at) VALUES (?, '[]', NULL, ?)").run(
    userId,
    Date.now(),
  );

  const { token, expiresAt } = createSession(userId);
  const secure =
    req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:";
  await setSessionCookie(token, expiresAt, secure);

  return NextResponse.json({ user: { id: userId, email, name } }, { status: 201 });
}
